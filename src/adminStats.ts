import { services, serviceLabels, type Balances, type Dashboard, type Day, type Limits } from "../shared/limits";

const byId = (id: string) => document.getElementById(id)!;
export const format = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });
export const searchDollars = (cents: number) => (cents / 100).toLocaleString("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 3,
});
function node(tag: string, text = "") {
  const item = document.createElement(tag);
  item.textContent = text;
  return item;
}

// line draws continuous use on the dashboard. The rest are counts, drawn as bars.
type Metric = { title: string; value: (day: Day) => number | null; cap?: keyof Limits; line?: boolean; note?: string };
const noData = " A dash means no data.";
export const callMetrics: Metric[] = [
  { title: "Call links created", value: d => d.calls?.created ?? null, note: "Every new call link, even if nobody joined." + noData },
  { title: "Calls connected", value: d => d.calls?.connected ?? null, note: "Calls where both people got through." + noData },
  { title: "Calls that failed", value: d => d.calls?.failed ?? null, note: "Someone waited over 10 seconds and left without connecting." + noData },
  { title: "Call reconnects", value: d => d.calls?.reconnects ?? null, note: "Dropped calls that came back by themselves." + noData },
  { title: "Calls using the relay", value: d => d.calls?.relayed ?? null, note: "Calls Cloudflare carried because the direct route was blocked." + noData },
  { title: "Call minutes", value: d => d.calls ? d.calls.seconds / 60 : null, line: true, note: "Time both people were connected." + noData },
];
export const metrics: Metric[] = [
  { title: "Chat messages", value: d => d.chats, cap: "chatSite" },
  { title: "Voice minutes", value: d => d.seconds / 60, cap: "inputSite", line: true },
  { title: "Spoken characters", value: d => d.characters, cap: "outputSite", line: true },
  { title: "Gemini search reserved", value: d => d.milliUsd / 10, cap: "searchCents", line: true },
  { title: "Firecrawl credits reserved", value: d => d.credits, cap: "credits", line: true },
  { title: "App page loads", value: d => d.views, note: "App loads, including repeats." + noData },
  ...callMetrics,
];
const metric = () => byId("metric") as HTMLSelectElement;
export function setupChart(update: () => void) {
  metric().replaceChildren(...metrics.map((m, i) => new Option(m.title, String(i))));
  metric().onchange = update;
}

export function selectLimit(id: string) {
  const i = metrics.findIndex(m => m.cap === id);
  if (i >= 0 && !metric().options[i].disabled) metric().value = String(i);
}

export function severity(value: number, limit: number) {
  return !limit ? "" : value >= limit ? "full" : value >= limit * .8 ? "near" : "";
}
export function percent(value: number, limit: number) {
  const pct = value / limit * 100;
  return pct > 0 && pct < .1 ? "<0.1%" : format(Math.floor(pct * 10) / 10) + "%";
}
export function meterTrack(value: number, max: number) {
  const track = node("div");
  track.className = "meter " + severity(value, max);
  track.setAttribute("aria-hidden", "true");
  const fill = node("i");
  fill.style.width = (max ? Math.min(100, value / max * 100) : 0) + "%";
  if (value && max) fill.style.minWidth = "2px";
  track.append(fill);
  return track;
}
export function meter(label: string, value: number, max: number, display = format) {
  const reading = node("div", label);
  reading.className = "reading";
  reading.append(node("b", max ? display(value) + " of " + display(max) + " · " + percent(value, max) : "Off"));
  return [reading, meterTrack(value, max)];
}

export function renderStats(data: Dashboard, limits: Limits) {
  const today = data.history.at(-1)!;
  const summary = [
    ["App page loads", today.views], ["Chat messages", today.chats], ["Recordings", today.recordings], ["Voice replies", today.replies],
    ["Calls connected", today.calls?.connected ?? null], ["Call minutes", today.calls ? today.calls.seconds / 60 : null],
  ] as const;
  byId("stats").replaceChildren(...summary.map(([label, n]) => {
    const cell = node("div", label);
    cell.append(node("strong", n === null ? "No data" : format(n)));
    return cell;
  }));
  const select = metric();
  select.options[metrics.findIndex(m => m.cap === "credits")].disabled = !data.providers.firecrawl;
  if (select.selectedOptions[0]?.disabled) select.value = "0";
  const m = metrics[Number(select.value)];
  const cap = m.cap ? limits[m.cap] : 0;
  const display = m.cap === "searchCents" ? searchDollars : format;
  const preview = m.cap && limits[m.cap] !== data.limits[m.cap];
  // Low-volume days still need to be distinguishable under a large cap.
  const peak = Math.max(0, ...data.history.map(d => m.value(d) ?? 0));
  const zoom = peak > 0 && peak < cap / 5;
  const scale = Math.max(.01, zoom ? peak : Math.max(cap, peak));
  byId("scale").textContent = !m.cap ? m.note ?? ""
    : (preview ? "Preview · " : "") + (cap ? "Daily limit " + display(cap) : "Off") +
      (zoom ? " · Chart scaled to the busiest day." : cap ? " · Dashed line shows the selected limit." : "");
  byId("todayMeter").replaceChildren(...(cap ? meter("Today", m.value(today)!, cap, display) : []));
  byId("chart").replaceChildren(...data.history.map(d => {
    const value = m.value(d);
    const cell = node("div"), plot = node("div"), bar = node("i");
    plot.className = "column";
    if (cap && !zoom) {
      const line = node("span");
      line.style.bottom = cap / scale * 100 + "%";
      plot.append(line);
    }
    bar.className = severity(value ?? 0, cap);
    bar.style.height = (value ?? 0) / scale * 100 + "%";
    if (value) bar.style.minHeight = "2px";
    if (value !== null && cap) {
      cell.title = display(value) + " of " + display(cap) + " · " + percent(value, cap);
      cell.setAttribute("aria-label", d.day + " · " + cell.title);
    }
    plot.append(bar);
    const date = node("time", d === today ? "Today" : d.day.slice(5).replace("-", "/"));
    date.setAttribute("datetime", d.day);
    cell.append(node("b", value === null ? "–" : display(value)), plot, date);
    return cell;
  }));

  const alerts: HTMLElement[] = [];
  for (const { title, value, cap } of metrics) {
    if (!cap || (cap === "credits" && !data.providers.firecrawl)) continue;
    const max = limits[cap], used = value(today)!;
    const state = severity(used, max);
    if (!state) continue;
    const note = node("p", (max !== data.limits[cap] ? "Preview · " : "") + title + " · " + percent(used, max) +
      (state === "full" ? " used. Daily limit reached." : " used. Near the daily limit."));
    note.className = state;
    alerts.push(note);
  }
  for (const service of services) {
    const event = today.incidents[service];
    if (!event) continue;
    const detail = { rate: "Rate limit. Wait before retrying.", quota: "Quota reached. Check your plan and remaining credits.",
      access: "Access denied. Check the service credentials." }[event.kind];
    const note = node("p", serviceLabels[service] + " · " + event.count + " blocked today. Latest at " +
      new Date(event.at).toISOString().slice(11, 16) + " UTC. " + detail);
    note.className = "near";
    alerts.push(note);
  }
  byId("alerts").replaceChildren(...alerts);
}

export function renderBalances(balances: Balances, providers: Dashboard["providers"]) {
  byId("balances").replaceChildren(...(["elevenlabs", "firecrawl"] as const).map(key => {
    const box = node("div");
    const link = document.createElement("a");
    link.href = key === "elevenlabs" ? "https://elevenlabs.io/app/subscription" : "https://www.firecrawl.dev/app";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = serviceLabels[key] + " account";
    box.append(link);
    const result = balances[key];
    if (!result) {
      const configured = key === "elevenlabs" ? providers.voice : providers.firecrawl;
      box.append(node("p", configured ? "Balance unavailable. Check access in your account." : "No API key connected."));
    } else {
      const { remaining, total } = result;
      box.append(node("p", format(remaining) + " credits left · Plan includes " + format(total)));
      if (remaining <= total * .2) {
        const note = node("p", remaining <= 0 ? "No included credits left. Check billing." : "Low balance. Review your plan before increasing site limits.");
        note.className = remaining <= 0 ? "full" : "near";
        box.append(note);
      }
    }
    return box;
  }));
}
