// Only remove an address in front of a request. Preserve names inside the query.
function stripAddress(raw: string): string {
  const text = raw.trim().replace(/\s+/g, " ").replace(/\b(what|who|how|where|when)s\b/gi, "$1's");
  const greeting = /^(?:(?:hey|hi|hello|okay|ok|all right|alright|so|well|um|uh)[,.!\s]+)+/i;
  const rest = text.replace(greeting, "");
  const address = rest.match(/^([\p{L}’'-]+)([,.!\s]+)(?=(?:what|who|when|where|why|which|how|is|are|do|did|will|can|could|would|please|tell|give|show|check|look up|search|google|find|any)\b)/iu);
  if (address && (rest !== text || /[,.!]/.test(address[2]) || /^avatar$/i.test(address[1]))
      && !/^(?:i|my|we|you|our|what|who|where|when|how|why|which|please|tell|search|check|google|can|could|would|will|do|did|is|are|never|stop|don['’]?t|no)$/i.test(address[1])) {
    return rest.slice(address[0].length);
  }
  return rest.replace(/^avatar[,\s]+/i, "");
}

function requestText(raw: string): string {
  return stripAddress(raw).replace(/^(?:do you know|i (?:was wondering|wonder)|can you find out) (?=(?:what|when|where|who|which|how|if|whether)\b)/i, "");
}

const explicit = /^(?:search(?: (?:the )?(?:web|internet|online))?(?: for)?|look up|google|find online|check (?:online|the web)(?: for)?)\s+(.+)/i;
const current = /\b(?:latest|breaking news|live scores?|the score|news (?:on|about|from)|(?:stock|share) prices?|trading at|forecast|current(?:ly)?|exchange rate|today['’]s|tonight['’]s|weather|headlines?)\b/i;
const dated = /\b(?:today|tonight|tomorrow|yesterday|this (?:morning|week|month|year)|last night|right now|the news|newest|just (?:won|released)|who won|price of|how much (?:is|does) .+ cost|is .+ open)\b/i;
export function webQuery(text: string): { kind: "current" | "lookup"; query: string } | null {
  const input = requestText(text).replace(/^(?:(?:can|could|would|will) you )?(?:please )?/i, "");
  // A capability question should never spend search budget.
  if (/^(?:search|check|browse)(?: (?:the )?(?:web|internet|online))?(?: for)?[?!.]*$/i.test(input)) return null;
  const request = explicit.exec(input)?.[1]?.trim();
  const query = request || input;
  const question = /^(?:what|who|when|where|why|which|how|is|are|do|did|will|has|have|if|whether|give me|show me|tell me|check|any)\b/i.test(query);
  const short = /^(?:the )?(?:news|latest|weather|forecast|headlines|scores?|current price|stock price)\b/i.test(query);
  if (!request && !short && !question) return null;
  if (!request && /\b(?:you|your|my|me|i|we|our)\b/i.test(query.replace(/^(?:give|show|tell) me /i, ""))) return null;
  if (short || current.test(query) || dated.test(query)) return { kind: "current", query };
  return request ? { kind: "lookup", query } : null;
}

const access = /^(?:(?:hey )?avatar[,\s]+)?(?:(?:can|could|do|are|will) you (?:really |actually |still )?(?:have (?:live )?access to|access|connect(?:ed)? to|use|browse|search|check|surf)|can you get) (?:the )?(?:internet|web|online|live (?:data|information))(?: (?:right )?now)?[?!.]*$/i;
const weather = /\b(?:weather|forecast|rain(?:ing|y)?|snow(?:ing|y)?|temperature|sunny|windy|umbrella|how (?:hot|cold|warm))\b/i;
const period = /\b(?:today|tonight|tomorrow(?: morning| afternoon| evening)?|this weekend|next week|(?:on )?(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i;
const cityPrompt = "Which city should I check the weather for?";

function cityName(raw: string): string | undefined {
  const name = raw.replace(period, "").replace(/\b(?:right now|please|look like|like|be|going to|will it|is it|the weather|weather|forecast)\b.*$/i, "")
    .replace(/[?.!,\s]+$/, "").trim();
  if (/\b(?:me|my|here|there|home|you|i|we|and|but|is|are|the|in|at|near|for|it|this|that|what|where|when|how|why|tell|give|show|search|please|will|can|could|should|do|did|thanks|thank|never|forget|cancel|stop|about|a|an|to|need|want|no|yes|hello|hi|your|our|like|check|today|tomorrow|tonight|rain|snow|temperature)\b/i.test(name)) return;
  if (/^\p{L}[\p{L}.'’-]*(?:,? +\p{L}[\p{L}.'’-]*){0,4}$/u.test(name)) return name;
}

type Route = { query: string } | { reply: string } | null;

// Rebuild context from adjacent weather turns only. Never send the transcript to Firecrawl.
export function routeSearch(turns: readonly { role: string; text: string }[], enabled: boolean): Route {
  const text = requestText(turns[turns.length - 1].text);
  if (access.test(text) || /^(?:are you online|can you (?:go|search|look things up) online|do you have (?:internet|web) access)(?: right now)?[?!.]*$/i.test(text)) return { reply: enabled
    ? "I can search the web and show sources. Ask about weather in a city or say “search for” followed by your question."
    : "Web search is off right now. We can still chat." };

  let city: string | undefined;
  let when: string | undefined;
  let topic: string | undefined;
  let active = false;
  let assistant = "";
  for (const turn of turns) {
    if (turn.role === "assistant") { assistant = turn.text; continue; }
    const question = requestText(turn.text).replace(/^(?:(?:can|could|would|will) you )?(?:please )?(?:tell me |check )?/i, "");
    const input = explicit.exec(question)?.[1] ?? question;
    const day = input.match(period)?.[0];
    const remainder = input.replace(period, "").replace(/[?.!]+$/, "").trim();
    const follow = active && day && /^(?:and|what about|how about)?$/i.test(remainder);
    const place = active && !weather.test(input) && (assistant === cityPrompt || /^(?:what about|how about|and in|in) /i.test(input))
      ? cityName(input.replace(/^(?:what about |how about |and |i(?:['’]m| am) )?(?:in )?/i, "")) : undefined;
    const prefix = input.match(/^(.+?) (?:weather|forecast)\b/i)?.[1];
    const cityFirst = prefix && cityName(prefix);
    const general = /^(?:what (?:is|does) (?:a |an )?|why |how (?:do|does|is) )/i.test(input) && !day && !/\b(?:in|near|for|at|the|here|outside)\b/i.test(input);
    const forecast = !general && weather.test(input) && (cityFirst || /^(?:what|how|will|is|are|should|do|does|did|if|whether|when|any|weather|forecast|rain|snow|temperature|the|give|show|would|could|can)\b/i.test(input))
      && !/\b(?:my(?! (?:city|area|location))|your|you|feel|remember|told|dream|means?)\b/i.test(input);
    if (!forecast && !follow && !place) {
      active = false;
      city = when = topic = undefined;
    } else {
      const location = input.match(/\b(?:in|for|near|around|at) (.+)$/i)?.[1];
      const local = /\b(?:near me|my (?:city|area|location)|here|where I live)\b/i.test(input);
      city = local ? undefined : place || (location && cityName(location)) || cityFirst || city;
      if (forecast) topic = input.match(/\b(?:rain|snow|wind|temperature)\b/i)?.[0];
      when = day ?? (forecast ? undefined : when);
      active = true;
    }
    assistant = "";
  }
  if (!active) return webQuery(turns[turns.length - 1].text);
  if (!city) return { reply: cityPrompt };
  return { query: [city, "weather forecast", when ?? "today", topic].filter(Boolean).join(" ") };
}
