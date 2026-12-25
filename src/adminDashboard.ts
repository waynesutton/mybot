import { callMetrics, searchDollars, format, meterTrack, metrics, percent, severity } from "./adminStats";
import type { Dashboard, Day, Limits } from "../shared/limits";

const get = (id: string) => document.getElementById(id)!;
const date = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(day).toLocaleDateString("en-US", { timeZone: "UTC", ...options });
const short = (day: string) => date(day, { month: "short", day: "numeric" });
const rows: typeof metrics = [
  ...metrics.filter(m => !m.line && !callMetrics.includes(m)).reverse(),
  { title: "Recordings", value: (d: Day) => d.recordings },
  { title: "Voice replies", value: (d: Day) => d.replies },
  ...callMetrics,
  ...metrics.filter(m => m.line && !callMetrics.includes(m)),
];

// Each UTC day is centered in the same column, regardless of the row's units.
function plot(graph: HTMLElement, values: (number | null)[], line: boolean) {
  const peak = Math.max(.01, ...values.map(n => n ?? 0));
  const heights = values.map(n => n ? Math.max(3, n / peak * 48) : 0);
  const columns = values.map((value, i) => {
    const column = document.createElement("span");
    if (value === null) column.textContent = "–";
    else {
      const mark = document.createElement("i");
      // The admin CSP drops style attributes in HTML strings, so set this through the DOM.
      mark.style.setProperty("--height", heights[i] + "px");
      column.append(mark);
    }
    return column;
  });
  // Only continuous series get a line. It starts at the first recorded day.
  if (!line) return graph.replaceChildren(...columns);
  const known = heights.flatMap((h, i) => values[i] === null ? [] : [(i * 100 + 50) + "," + (54 - h)]);
  if (!known.length) return graph.replaceChildren(...columns);
  const points = known.join(" "), first = known[0].split(",")[0], last = known.at(-1)!.split(",")[0];
  graph.innerHTML = '<svg aria-hidden="true" viewBox="0 0 700 60" preserveAspectRatio="none">' +
    '<polygon points="' + first + ',54 ' + points + ' ' + last + ',54"/><polyline points="' + points + '"/></svg>';
  graph.append(...columns);
}

function renderLimits(data: Dashboard, limits: Limits) {
  const today = data.history.at(-1)!;
  get("daily").replaceChildren();
  for (const { title, cap, value } of metrics) {
    if (!cap) continue;
    const enabled = cap !== "credits" || data.providers.firecrawl;
    const used = value(today)!, max = enabled ? limits[cap] : 0;
    const link = document.createElement("a");
    link.href = "#" + cap;
    link.className = "capacity t-focus-ring " + severity(used, max);
    const name = document.createElement("b"), amount = document.createElement("span");
    name.textContent = title;
    amount.textContent = max ? percent(used, max) : enabled ? "Off" : "No key";
    const track = meterTrack(used, max);
    const preview = limits[cap] !== data.limits[cap] && enabled ? "Draft · " : "";
    const display = cap === "searchCents" ? searchDollars : format;
    link.append(name, amount, track, preview + display(used) + (max ? " of " + display(max) : " used"));
    get("daily").append(link);
  }
}

export function setupDashboard() {
  const days = get("days"), series = get("series");
  let selected = ""; // Empty follows today through midnight.
  const buttons = Array.from({ length: 7 }, () => {
    const button = document.createElement("button");
    button.className = "t-focus-ring";
    button.type = "button";
    days.append(button);
    return button;
  });
  function render(data: Dashboard, limits: Limits) {
    const { history, day } = data;
    const start = history[0].day;
    get("range").textContent = short(start) + " – " + short(day) + " UTC";
    renderLimits(data, limits);
    const charts = rows.map(({ title, value, cap, line = false }) => {
      const row = document.createElement("div"), label = document.createElement("div");
      const number = document.createElement("strong"), graph = document.createElement("div");
      row.className = "trend";
      label.append(title, number);
      const values = history.map(value);
      graph.className = line ? "curve" : "bars";
      graph.setAttribute("aria-hidden", "true");
      plot(graph, values, line);
      graph.onclick = event => {
        const { left, width } = graph.getBoundingClientRect();
        buttons[Math.min(6, Math.floor((event.clientX - left) * 7 / width))]?.click();
      };
      row.append(label, graph);
      return { row, number, values, cap };
    });
    series.replaceChildren(...charts.map(c => c.row));
    function choose(index: number) {
      selected = index === 6 ? "" : history[index].day;
      buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(index === i)));
      get("period").textContent = selected ? short(selected) : "Today";
      for (const { row, number, values, cap } of charts) {
        const n = values[index];
        number.textContent = n === null ? "No data" : cap === "searchCents" ? searchDollars(n) : format(n);
        row.querySelector(".selected")?.classList.remove("selected");
        row.querySelectorAll("span")[index].classList.add("selected");
      }
    }
    buttons.forEach((button, i) => {
      const d = history[i].day;
      button.textContent = date(d, { weekday: "short" });
      const label = document.createElement("small");
      label.textContent = i === 6 ? "Today" : d.slice(-2);
      button.append(label);
      button.title = short(d);
      button.setAttribute("aria-label", date(d, { dateStyle: "full" }) + " UTC");
      button.onclick = () => choose(i);
      button.onkeydown = e => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        const next = buttons[(i + (e.key === "ArrowRight" ? 1 : 6)) % 7];
        next.focus();
        next.click();
      };
    });
    const index = history.findIndex(d => d.day === selected);
    choose(index < 0 ? 6 : index);
  }
  return { render, clear() {
    selected = "";
    for (const id of ["series", "daily", "range", "period", "dashboardStatus"]) get(id).replaceChildren();
    for (const button of buttons) {
      button.onclick = button.onkeydown = null;
      button.textContent = button.title = "";
      button.removeAttribute("aria-pressed");
      button.removeAttribute("aria-label");
    }
  }};
}
