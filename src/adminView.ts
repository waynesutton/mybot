import { callMetrics, searchDollars, format, meter, setupChart, selectLimit, renderStats, renderBalances } from "./adminStats";
import { setupDashboard } from "./adminDashboard";
import { serviceLabels, messageLength, messageKeys, validateMessages, type Balances, type Messages, controls, keys, validate, type Control, type Limits, type Dashboard } from "../shared/limits";

export const element = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const focusStyles = () => document.querySelectorAll("a,button,input,select,textarea").forEach(e => e.classList.add("t-focus-ring"));
const groups = [
  ["voice", "What visitors say", ["inputRate", "inputClient", "inputSite"]],
  ["speech", "What Avatar says", ["outputRate", "outputClient", "outputSite", "deviceVoice"]],
  ["chat", "Chat", ["chatRate", "chatClient", "chatSite"]],
  ["search", "Web search", ["searchCents", "credits"]],
  ["calls", "Calls", ["callRate", "callHours"]],
] as const;
const number = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 3 });
const field = (k: Control) => element<HTMLInputElement>(k);

function usage(data: Dashboard, limits: Limits) {
  const u = data.history.at(-1)!, l = limits, p = data.providers;
  renderStats(data, l);
  element("date").textContent = data.day + " · Site totals reset at 00:00 UTC";
  element("identity").textContent = data.username;
  element("updated").textContent = data.updated
    ? "Last saved by " + data.updated.by + " on " + new Date(data.updated.at).toLocaleString() : "Using deployment defaults.";
  element("voiceInfo").textContent = (p.input ? "ElevenLabs Scribe" : "Transcription unavailable") + " · " + number(u.recordings) + " recordings";
  element("voiceUsage").replaceChildren(...meter("Minutes", u.seconds / 60, l.inputSite));
  element("speechInfo").textContent = (p.output ? "ElevenLabs" : "Hosted speech unavailable") + " · " + number(u.replies) + " replies";
  element("speechUsage").replaceChildren(...meter("Characters", u.characters, l.outputSite));
  element("chatInfo").textContent = p.chat ? "Talk and Type share this limit." : "Chat is disabled on this deployment.";
  element("chatUsage").replaceChildren(...meter("Messages", u.chats, l.chatSite));
  element("searchInfo").textContent = p.firecrawl ? "Each lookup reserves $0.001 and two Firecrawl credits. Together the limits allow up to " + number(Math.min(l.searchCents * 10, l.credits / 2)) + " searches per UTC day." : "Keyless Firecrawl. The credit cap applies after you connect a key.";
  element("searchUsage").replaceChildren(...meter("Gemini search reserved", u.milliUsd / 10, l.searchCents, searchDollars),
    ...(p.firecrawl ? meter("Credits reserved", u.credits, l.credits) : []));
  element("callsInfo").textContent = "Limits apply to new call links. Existing calls keep their expiry.";
  element("callsUsage").replaceChildren(...callMetrics.map(({ title, value }) => {
    const line = document.createElement("div"), total = document.createElement("b"), n = value(u);
    line.className = "reading";
    total.textContent = n === null ? "No data" : format(n);
    line.append(title, total);
    return line;
  }));
}

export function dashboard(load: () => Promise<Dashboard>, save: (limits: Limits, revision: number, messages: Messages) => Promise<void>,
  balances: () => Promise<Balances>) {
  const form = element<HTMLFormElement>("editor");
  const analytics = setupDashboard();
  const views = element("adminViews");
  const notice = element("notice");
  const submit = form.querySelector<HTMLButtonElement>(".primary")!;
  const discard = element<HTMLButtonElement>("discard");
  const refresh = element<HTMLButtonElement>("refresh");
  let current: Dashboard | undefined;
  let busy = false;
  let dirty = false;
  let showingCharts = false;
  const report = (message: string) => {
    notice.textContent = message;
    element("dashboardStatus").textContent = message === "All changes saved" ? "" : message;
  };
  // Both views share the authenticated session, draft and provider check.
  function route() {
    if (!current) return;
    showingCharts = location.hash === "#dashboard";
    element("analytics").hidden = !showingCharts;
    element("settingsView").hidden = showingCharts;
    element("workspace").classList.toggle("charts", showingCharts);
    element("viewTitle").textContent = showingCharts ? "Dashboard" : "Usage and limits";
    for (const link of views.querySelectorAll("a")) {
      if (link.hash === (showingCharts ? "#dashboard" : "#settings")) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    if (showingCharts) {
      element("warnings").append(element("alerts"));
      element("accounts").append(element("providers"));
      const draft = read();
      analytics.render(current, validate(draft) ? current.limits : draft);
    } else {
      element("overview").append(element("alerts"));
      form.before(element("providers"));
    }
    const target = element(location.hash.slice(1));
    if (!showingCharts && target && element("settingsView").contains(target)) {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: target instanceof HTMLInputElement ? "center" : "start" });
    } else {
      window.scrollTo(0, 0);
      element("viewTitle").focus({ preventScroll: true });
    }
  }
  window.addEventListener("hashchange", route);
  const read = () => Object.fromEntries(keys.map(k => [k, field(k).value === "" ? NaN : Number(field(k).value)])) as Limits;
  element("groups").innerHTML = groups.map(([id, title, fields]) =>
    '<section class="group" id="' + id + '"><div><h2>' + title + '</h2><p id="' + id + 'Info"></p><div id="' + id + 'Usage"></div></div><div class="fields">' +
    fields.map(k => {
      const [label, , min, max] = controls[k];
      // A 0 to 1 control is a switch, so show it as Off and On.
      if (max === 1) return '<label>' + label + '<select id="' + k + '"><option value="0">Off</option><option value="1">On</option></select></label>';
      return '<label>' + label + '<input required type="number" inputmode="numeric" id="' + k + '" min="' + min + '" max="' + max + '" step="' + (k === "credits" ? 2 : 1) + '"></label>';
    }).join("") + "</div></section>").join("");
  const messageField = (key: keyof Messages) => element<HTMLTextAreaElement>("message-" + key);
  element("copyFields").innerHTML = messageKeys.map(key => '<label>' +
    (key === "all" ? "Shared message" : serviceLabels[key] + " override") +
    '<textarea id="message-' + key + '" rows="' + (key === "all" ? 4 : 2) + '" maxlength="' + messageLength + '"></textarea></label>').join("");
  const messages = () => Object.fromEntries(messageKeys.map(key => [key, messageField(key).value])) as Messages;
  const creditButton = element<HTMLButtonElement>("checkCredits");
  let session = 0;
  creditButton.onclick = async () => {
    const start = session;
    creditButton.disabled = true;
    element("checked").textContent = "Checking balances…";
    try {
      const result = await balances();
      if (!current || start !== session) return;
      renderBalances(result, current.providers);
      element("checked").textContent = "Checked at " + new Date().toLocaleTimeString();
      focusStyles();
    } catch {
      if (start === session) element("checked").textContent = "Could not check balances. Try again later.";
    } finally { if (start === session) creditButton.disabled = false; }
  };
  setupChart(check);
  focusStyles();
  function check() {
    if (!current) return;
    const next = read(), text = messages();
    const changed = keys.filter(k => next[k] !== current!.limits[k]);
    const edits = messageKeys.filter(k => text[k] !== current!.messages[k]);
    const count = changed.length + edits.length;
    dirty = count > 0;
    const error = validate(next) ?? validateMessages(text);
    const limits = validate(next) ? current.limits : next;
    usage(current, limits);
    if (showingCharts) analytics.render(current, limits);
    for (const k of messageKeys) messageField(k).classList.toggle("dirty", edits.includes(k));
    for (const k of keys) field(k).classList.toggle("dirty", changed.includes(k));
    discard.disabled = !dirty || busy;
    submit.disabled = !dirty || busy || !!error;
    refresh.disabled = busy;
    report(error ?? (dirty ? count + " unsaved " + (count === 1 ? "change" : "changes") : "All changes saved"));
  }
  function fill(data: Dashboard) {
    const opening = !current;
    current = data;
    for (const k of keys) field(k).value = String(data.limits[k]);
    for (const k of messageKeys) messageField(k).value = data.messages[k];
    check();
    if (opening) {
      views.hidden = false;
      requestAnimationFrame(route);
      creditButton.click();
    }
  }
  form.oninput = event => {
    if (event.target instanceof HTMLInputElement) selectLimit(event.target.id);
    check();
  };
  discard.onclick = () => { if (current) fill(current); };
  let refreshing = false;
  async function reload() {
    if (refreshing || busy || !current) return;
    const before = current;
    refreshing = refresh.disabled = true;
    try {
      const data = await load();
      if (busy || current !== before) return;
      if (!dirty) fill(data);
      else if (current.revision === data.revision) { current = data; check(); }
      else report("Settings changed elsewhere. Discard edits and refresh to reload.");
    } catch { if (current === before) report("Could not refresh. Your edits are still here."); }
    finally { refreshing = false; refresh.disabled = busy; }
  }
  refresh.onclick = reload;
  window.setInterval(() => { if (!document.hidden) void reload(); }, 60000);
  form.onsubmit = async e => {
    e.preventDefault();
    if (!current || busy || !dirty || validate(read()) || validateMessages(messages())) return;
    const start = session;
    busy = true;
    check();
    for (const k of keys) field(k).disabled = true;
    for (const k of messageKeys) messageField(k).disabled = true;
    report("Saving…");
    let message = "";
    try {
      await save(read(), current.revision, messages());
      message = "Saved. Refresh to load the latest settings.";
      const updated = await load();
      if (start === session) fill(updated);
      message = "Changes saved";
    } catch {
      message ||= "Could not save. Refresh to check for changes.";
    } finally {
      busy = false;
      for (const k of keys) field(k).disabled = false;
      for (const k of messageKeys) messageField(k).disabled = false;
      check();
      report(message);
    }
  };
  window.addEventListener("beforeunload", e => { if (dirty) e.preventDefault(); });
  return { fill, clear() {
    session++;
    views.hidden = true;
    showingCharts = false;
    analytics.clear();
    creditButton.disabled = false;
    for (const id of ["stats", "chart", "todayMeter", "scale", "alerts", "balances", "checked", "date", "notice"]) element(id).replaceChildren();
    current = undefined;
    dirty = false;
    form.reset();
    element("identity").textContent = "";
    element("updated").textContent = "";
    for (const [id] of groups) {
      element(id + "Info").textContent = "";
      element(id + "Usage").replaceChildren();
    }
  }, dirty: () => dirty };
}
