import { AvatarScene } from "./engine";
import { decodePerson } from "./person-params";
import { applyLook, sharedStyle } from "./share-look";

// The embed only mounts the renderer. No editor, local preferences or live services.
async function render(scene: AvatarScene): Promise<void> {
  const params = new URLSearchParams(location.search);
  scene.setStyle(sharedStyle(params.get("style")) ?? "feelings");
  if (scene.styleId === "person") {
    const code = new URLSearchParams(location.hash.slice(1)).get("p");
    const person = code ? decodePerson(code) : null;
    if (person) scene.setPerson(person);
  }
  applyLook(scene, params);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  scene.debugStill = reduced.matches;
  reduced.addEventListener("change", () => { scene.debugStill = reduced.matches; });

  if (scene.styleId === "visi") {
    const [{ sharedVisi }, { mount }] = await Promise.all([import("./share-visi"), import("./visi/render")]);
    const { store, framing } = sharedVisi(params, false, scene.selectedMood);
    const renderer = mount(scene.canvas, store);
    scene.visi = (width, height, _level, mouth, pose, projection) => {
      renderer.update({ mouth, pose, framing, still: reduced.matches });
      renderer.draw(width, height, projection[0], projection[12], projection[13]);
    };
  }

  const bg = params.get("bg");
  if (bg && bg !== "off") {
    const { BGS, BgLayer } = await import("./backgrounds");
    const mode = BGS.findIndex(b => b.id === bg);
    if (mode >= 0) {
      const backdrop = new BgLayer(document.querySelector<HTMLCanvasElement>("#backdrop")!, scene);
      backdrop.readOptions(params, mode);
      backdrop.set(true, mode);
    }
  }
}

async function start() {
  let scene: AvatarScene | undefined;
  try {
    scene = new AvatarScene(document.querySelector<HTMLCanvasElement>("#view")!);
    await render(scene);
  } catch {
    scene?.dispose();
    document.querySelectorAll("canvas").forEach(canvas => { canvas.hidden = true; });
    document.getElementById("embed-error")!.hidden = false;
  }
}
void start();
