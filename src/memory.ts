import { faces, type Change, type Face, type Memory } from "../shared/memory";
import "./memory.css";

const errors: Record<string, string> = {
  expired: "This guest session has expired. Close Memory and reopen it to start again.",
  changed: "Another tab changed memory. Reopen Memory to see the latest version.",
  limit: "Too many changes. Give it a minute and try again.",
  facts: "You have 30 facts. Remove one before adding another.",
  profiles: "You have six agents. Remove one before adding another.",
  unavailable: "Supermemory is unavailable. Your Convex facts still work.",
};
export async function guestRequest(change: Change, revision?: number): Promise<Memory | null> {
  const response = await fetch("/api/memory", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...change, revision }), signal: AbortSignal.timeout(9000),
  });
  if (response.status === 401 && change.op === "read") return null;
  const payload = await response.json();
  if (!response.ok) throw new Error(errors[payload.error] ?? "Couldn’t update memory. Check your connection and try again.");
  return payload;
}

export function fillFaces(select: HTMLSelectElement) {
  for (const face of faces) select.add(new Option(face === "person" ? "People" : face[0].toUpperCase() + face.slice(1), face));
}

export function initMemory(choose: (face: Exclude<Face, "auto">) => void) {
  if (window.top !== window.self) {
    document.getElementById("guest-tools")?.setAttribute("hidden", "");
    return;
  }
  const dialog = document.createElement("dialog");
  dialog.id = "memory"; dialog.setAttribute("aria-labelledby", "mem-title");
  dialog.innerHTML = `
    <header><h2 id="mem-title">Memory</h2><button type="button" id="mem-close">Done</button></header>
    <div class="mem-body">
      <p class="mem-note">Private to this browser profile. Anyone using it can see saved facts. Clearing site data loses access.</p>
      <div id="mem-start" hidden>
        <h3>Remember across looks</h3>
        <p>Save only facts you choose. Avatar sends them to its chat model during Talk and Type. Web searches stay separate.</p>
        <p>Guest data expires after 30 days of inactivity. Avoid private credentials.</p>
        <button id="mem-create" class="mem-primary">Start guest memory</button>
      </div>
      <div id="mem-controls" hidden>
        <label class="mem-toggle"><input type="checkbox" id="mem-recall"> Use saved facts in private chat</label>
        <p id="mem-expiry"></p>
        <h3>Active agent</h3>
        <div class="mem-row"><select id="mem-profile" aria-label="Active agent"></select><button id="mem-new">New</button><button id="mem-rename">Edit</button></div>
        <form id="mem-agent" hidden>
          <label>Agent name<input id="mem-name" maxlength="32" required></label>
          <label>Look<select id="mem-face"></select></label>
          <div class="mem-row"><button class="mem-primary">Save agent</button><button type="button" id="mem-cancel">Cancel</button>
          <button type="button" class="mem-danger" id="mem-drop">Delete agent</button></div>
        </form>
        <h3>Saved facts</h3>
        <p>Shared facts apply to all your private agents. New facts go to Convex. Avoid sensitive information.</p>
        <form id="mem-add">
          <label>What should Avatar remember?<input id="mem-text" maxlength="180" required></label>
          <div class="mem-row"><select id="mem-scope" aria-label="Fact scope"></select><button class="mem-primary">Save fact</button></div>
        </form>
        <div id="mem-list"></div>
        <details><summary>Optional Supermemory</summary>
          <p id="mem-service"></p>
          <label class="mem-toggle"><input type="checkbox" id="mem-semantic"> Use Supermemory</label>
        </details>
        <div class="mem-row"><button id="mem-export">Export data</button><button id="mem-erase" class="mem-danger">Erase guest data</button></div>
      </div>
      <p role="status" id="mem-status"></p>
    </div>`;
  document.body.append(dialog);
  const get = <T extends HTMLElement = HTMLButtonElement>(id: string) => dialog.querySelector<T>("#mem-" + id)!;
  const field = (id: string) => get<HTMLInputElement>(id);
  const select = (id: string) => get<HTMLSelectElement>(id);
  fillFaces(select("face"));
  let data: Memory | null = null, busy = false, editing = "";
  const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("avatar-memory") : null;
  const resetChat = () => window.dispatchEvent(new Event("avatar:memory-change"));
  if (channel) channel.onmessage = () => {
    resetChat();
    if (dialog.open) { dialog.close(); void open(); }
  };
  function confirmButton(button: HTMLButtonElement, label: string, run: () => void) {
    const original = button.textContent;
    function restore() { button.textContent = original; button.onclick = ask; }
    function ask() {
      button.textContent = label;
      button.onblur = restore;
      button.onclick = () => { restore(); run(); };
    }
    restore();
  }
  function render() {
    get("start").hidden = !!data; get("controls").hidden = !data;
    get("list").replaceChildren(); get("agent").hidden = true;
    if (!data) return;
    const active = data.profiles.find(p => p.id === data!.active);
    field("recall").checked = data.enabled;
    get("expiry").textContent = "Guest access expires " + new Date(data.expires).toLocaleDateString() + ". Changes reset the 30 days.";
    select("profile").replaceChildren(new Option("Avatar", ""), ...data.profiles.map(p => new Option(p.name, p.id)));
    select("profile").value = data.active;
    get("rename").hidden = !active;
    select("scope").replaceChildren(new Option("All my agents", ""));
    if (active) select("scope").add(new Option(active.name + " only", active.id, true, true));
    for (const fact of data.facts.filter(f => !f.profile || f.profile === data!.active)) {
      const form = document.createElement("form");
      form.innerHTML = '<label><span></span><input required maxlength="180"></label><div class="mem-row"><button>Update</button><button type="button" class="mem-danger">Delete</button></div>';
      form.querySelector("span")!.textContent = fact.profile ? active!.name + " only" : "All my agents";
      const input = form.querySelector("input")!;
      input.value = fact.text;
      form.onsubmit = e => { e.preventDefault(); void run({ op: "edit", id: fact.id, text: input.value }); };
      confirmButton(form.querySelector(".mem-danger")!, "Confirm delete", () => void run({ op: "remove", id: fact.id }));
      get("list").append(form);
    }
    field("semantic").disabled = !data.available && !data.semantic;
    field("semantic").checked = data.semantic;
    get("service").textContent = data.available || data.semantic
      ? "Send saved facts and private chat queries to Supermemory for matching. Turning this off requests remote deletion. Production removal can take 30 days and backups rotate after 90 days."
      : "This host hasn’t configured Supermemory. Convex saves your facts without it.";
  }
  async function run(change: Change) {
    if (busy) return;
    busy = true; get("status").textContent = "Working…";
    dialog.setAttribute("aria-busy", "true");
    get("controls").inert = true;
    try {
      let updated = await guestRequest(change, data?.revision);
      if (change.op === "open") {
        updated = await guestRequest({ op: "read" });
        if (!updated) throw Error("Enable cookies on this site to keep guest memory.");
      }
      data = updated;
      if (change.op !== "read") { resetChat(); channel?.postMessage("changed"); }
      if (change.op === "select" || change.op === "profile") {
        const face = data?.profiles.find(p => p.id === data!.active)?.face;
        if (face && face !== "auto") choose(face);
      }
      if (change.op === "add" || change.op === "erase") field("text").value = "";
      render();
      get("status").textContent = change.op === "read" ? "" : change.op === "erase" ? "Guest data erased." : "Saved.";
    } catch (error) {
      if (data) { field("recall").checked = data.enabled; field("semantic").checked = data.semantic; }
      get("status").textContent = error instanceof Error && error.name === "Error" ? error.message : "Memory unavailable. Try again later.";
    } finally { busy = false; get("controls").inert = false; dialog.removeAttribute("aria-busy"); }
  }
  async function open() {
    get("controls").hidden = get("start").hidden = true;
    dialog.showModal();
    await run({ op: "read" });
  }
  get("close").onclick = () => dialog.close();
  dialog.addEventListener("keydown", e => e.stopPropagation());
  dialog.onclose = () => {
    data = null; get("list").replaceChildren(); select("profile").replaceChildren(); select("scope").replaceChildren();
    field("text").value = field("name").value = "";
  };
  document.getElementById("open-memory")!.onclick = open;
  get("create").onclick = () => void run({ op: "open" });
  field("recall").onchange = () => void run({ op: "recall", enabled: field("recall").checked });
  field("semantic").onchange = () => void run({ op: "semantic", enabled: field("semantic").checked });
  select("profile").onchange = () => void run({ op: "select", id: select("profile").value });
  function profile(edit: boolean) {
    const p = edit && data ? data.profiles.find(p => p.id === data?.active) : undefined;
    editing = p?.id ?? ""; field("name").value = p?.name ?? ""; select("face").value = p?.face ?? "auto";
    get("drop").hidden = !editing; get("agent").hidden = false; field("name").focus();
  }
  get("new").onclick = () => profile(false);
  get("rename").onclick = () => profile(true);
  get("cancel").onclick = () => { get("agent").hidden = true; };
  get("agent").onsubmit = e => {
    e.preventDefault();
    void run({ op: "profile", name: field("name").value, face: select("face").value as Face, id: editing || undefined });
  };
  get("add").onsubmit = e => {
    e.preventDefault(); void run({ op: "add", text: field("text").value, profile: select("scope").value });
  };
  confirmButton(get("drop"), "Delete agent and its facts?", () => void run({ op: "drop", id: editing }));
  confirmButton(get("erase"), "Erase all agents and facts?", () => void run({ op: "erase" }));
  get("export").onclick = () => {
    if (!data) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ profiles: data.profiles, facts: data.facts }, null, 2)], { type: "application/json" }));
    a.download = "avatar-memory.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  if (location.hash === "#memory") void open();
}
