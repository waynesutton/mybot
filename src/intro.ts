import { openRing, preloadRing } from "./ring";

const seen = "avatar-intro-seen";

function hasSeenIntro(): boolean {
  try {
    if (localStorage.getItem(seen)) return true;
  } catch {
    /* Some embedded browsers only allow session storage. */
  }
  try {
    return !!sessionStorage.getItem(seen);
  } catch {
    return false;
  }
}

function rememberIntro(): void {
  try {
    localStorage.setItem(seen, "1");
  } catch {
    try {
      sessionStorage.setItem(seen, "1");
    } catch {
      /* Playback still works without storage. */
    }
  }
}

// Saved looks, call invites and other app links should go straight to their destination.
function introMode(): "first" | "replay" | null {
  if (window.top !== window || !["/", "/index.html"].includes(location.pathname) || location.hash) return null;
  const url = new URL(location.href);
  const replay = url.searchParams.get("intro") === "1";
  if (replay) url.searchParams.delete("intro");
  for (const key of url.searchParams.keys()) {
    if (!key.startsWith("utm_") && !["ref", "s", "t", "fbclid", "gclid"].includes(key)) return null;
  }
  // A replay link opens the film once without turning every reload into a replay.
  if (replay) {
    history.replaceState(history.state, "", url);
    return "replay";
  }
  return hasSeenIntro() ? null : "first";
}

function showPickHint(pick: HTMLElement): void {
  const hint = document.getElementById("pick-hint")!;
  // Talk has a width cap, so the seven phone buttons can differ in size.
  const align = () => {
    hint.style.left = `${pick.offsetLeft + pick.offsetWidth / 2}px`;
    hint.style.top = `${pick.offsetTop}px`;
  };
  const observer = new ResizeObserver(align);
  const dismiss = () => {
    observer.disconnect();
    hint.hidden = true;
    pick.removeEventListener("click", dismiss);
  };
  document.getElementById("pick-start")!.onclick = () => pick.click();
  document.getElementById("pick-dismiss")!.onclick = () => {
    dismiss();
    pick.focus({ preventScroll: true });
  };
  pick.addEventListener("click", dismiss);
  observer.observe(pick);
  align();
  hint.hidden = false;
}

// Only a first visit needs the Pick hint when the cards close without a choice.
function showRing(mode: "first" | "replay"): void {
  const pick = document.getElementById("lookbtn")!;
  openRing((picked) => {
    if (picked) return;
    if (mode === "first") showPickHint(pick);
    pick.focus({ preventScroll: true });
  });
}

export function initIntro(): void {
  const mode = introMode();
  if (!mode) return;
  if (mode === "first") {
    rememberIntro();
    showRing(mode);
    return;
  }

  // Only an explicit replay may load the poster or the film.
  const dialog = document.querySelector<HTMLDialogElement>("#intro");
  if (dialog?.showModal) playIntro(dialog);
  else showRing(mode);
}

function playIntro(dialog: HTMLDialogElement): void {
  const film = dialog.querySelector("video")!;
  const play = dialog.querySelector<HTMLButtonElement>("#intro-play")!;
  const sound = dialog.querySelector<HTMLButtonElement>("#intro-sound")!;
  const progress = dialog.querySelector<HTMLElement>(".intro-progress span")!;
  const close = () => dialog.close();

  // Pick once so rotating a phone never restarts playback or fetches the other cut.
  const wide = matchMedia("(min-aspect-ratio: 6/5)").matches;
  const source = wide ? "/demo/too-close-wide" : "/demo/too-close";
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const controller = new AbortController();
  let objectUrl: string | undefined;
  let failed = false;

  function release() {
    film.removeAttribute("src");
    film.load();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = undefined;
  }

  function showRetry() {
    if (!dialog.open) return;
    failed = true;
    release();
    play.textContent = "Retry";
  }

  function setMuted(muted: boolean) {
    film.muted = muted;
    sound.textContent = muted ? "Sound on" : "Mute";
  }

  async function start() {
    if (play.disabled) return;
    failed = false;
    if (!film.hasAttribute("src")) {
      const url = source + ".mp4";
      if (ios) {
        // Our static host sends the entire MP4 for range requests. Give iOS a seekable local file.
        play.disabled = true;
        play.textContent = "Loading";
        try {
          const response = await fetch(url, { signal: controller.signal });
          if (!response.ok) throw new Error("Video unavailable");
          const blob = await response.blob();
          if (!dialog.open) return;
          objectUrl = URL.createObjectURL(blob);
          film.src = objectUrl;
        } catch {
          showRetry();
          return;
        } finally {
          play.disabled = false;
        }
      } else {
        film.src = url;
      }
    }
    try {
      await film.play();
    } catch (error) {
      if (failed || !dialog.open) return;
      if (error instanceof DOMException && error.name === "NotAllowedError" && !film.muted) {
        // Keep the same source and captions when the browser requires silent autoplay.
        setMuted(true);
        try {
          await film.play();
          return;
        } catch {
          if (failed || !dialog.open) return;
          // If playback needs a tap, that tap should start the film with sound.
          setMuted(false);
        }
      }
      play.textContent = "Play";
    }
  }

  dialog.onclose = () => {
    if (!failed) rememberIntro();
    controller.abort();
    release();
    showRing("replay");
  };
  dialog.onkeydown = (e) => e.stopPropagation();
  dialog.onclick = (e) => {
    if (e.target === dialog) close();
  };
  dialog.querySelector<HTMLButtonElement>("#intro-close")!.onclick = close;
  dialog.querySelector<HTMLButtonElement>("#intro-skip")!.onclick = close;
  film.onended = close;
  film.onerror = showRetry;
  film.onplaying = () => {
    rememberIntro();
    preloadRing();
  };
  film.onplay = () => {
    play.textContent = "Pause";
  };
  film.onpause = () => {
    if (!failed) play.textContent = "Play";
  };
  film.ontimeupdate = () => {
    if (film.duration) progress.style.transform = `scaleX(${film.currentTime / film.duration})`;
  };
  play.onclick = () => (film.paused ? start() : film.pause());
  sound.onclick = () => {
    setMuted(!film.muted);
    if (!film.muted && film.paused) void start();
  };

  dialog.classList.toggle("wide", wide);
  film.poster = source + ".webp";
  dialog.showModal();
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) void start();
}
