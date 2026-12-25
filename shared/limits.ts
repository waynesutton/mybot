// [label, default, minimum, maximum] in the units shown in the editor.
export const controls = {
  inputRate: ["Recordings per IP per minute", 100, 1, 300],
  inputClient: ["Minutes per IP in 24 hours", 20, 1, 240],
  inputSite: ["Minutes per day, sitewide", 100, 1, 10000],
  outputRate: ["Replies per IP per minute", 12, 1, 300],
  outputClient: ["Characters per IP in 24 hours", 8000, 1, 1000000],
  outputSite: ["Characters per day, sitewide", 50000, 1, 1000000],
  // 0 keeps Avatar on ElevenLabs only: a failed or capped reply shows as a caption instead of the browser voice.
  deviceVoice: ["Device voice when ElevenLabs is unavailable", 0, 0, 1],
  chatRate: ["Messages per IP per minute", 12, 1, 300],
  chatClient: ["Messages per IP in 24 hours", 300, 1, 8000],
  chatSite: ["Messages per day, sitewide", 12000, 1, 1000000],
  searchCents: ["Gemini search budget in cents per day", 500, 0, 99999],
  credits: ["Firecrawl credits per day", 2000, 0, 100000],
  callRate: ["New calls per IP in 10 minutes", 25, 1, 500],
  callHours: ["Hours per new call", 2, 1, 24],
} as const;
export type Control = keyof typeof controls;
export type Limits = Record<Control, number>;
export const keys = Object.keys(controls) as Control[];
export const defaults = Object.fromEntries(keys.map(k => [k, controls[k][1]])) as Limits;
export function validate(limits: Limits) {
  for (const k of keys) {
    const [name, , min, max] = controls[k];
    if (!Number.isSafeInteger(limits[k]) || limits[k] < min || limits[k] > max)
      return name + " must be a whole number from " + min + " to " + max + ".";
  }
  if (limits.credits % 2) return "Use an even number of Firecrawl credits. Each search reserves two.";
}

export type Dashboard = {
  username: string;
  day: string;
  revision: number;
  limits: Limits;
  updated: { by: string; at: number } | null;
  messages: Messages;
  history: Day[];
  usage: Day;
  providers: { firecrawl: boolean; voice: boolean; chat: boolean; input: boolean; output: boolean };
};

export const serviceLabels = { elevenlabs: "ElevenLabs", firecrawl: "Firecrawl", gemini: "Gemini and AI Gateway", supermemory: "Supermemory" };
export type Service = keyof typeof serviceLabels;
export const services = Object.keys(serviceLabels) as Service[];
export const defaultMessages = {
  all: "Everything’s fine on your end. We’ve hit an API limit and the admin needs to raise it. Ping @waynesutton on X or come back later.",
  elevenlabs: "", firecrawl: "", gemini: "", supermemory: "",
};
export type Messages = typeof defaultMessages;
export const messageKeys = ["all", ...services] as const;
export const messageLength = 240;
export function validateMessages(messages: Messages) {
  if (!messages.all.trim()) return "Enter a shared message.";
  if (messageKeys.some(key => messages[key].length > messageLength))
    return "Keep each message within " + messageLength + " characters.";
}

export type Balance = { remaining: number; total: number } | null;
export type Balances = Record<"elevenlabs" | "firecrawl", Balance>;
export type Issue = "quota" | "rate" | "access";
export const noCalls = { created: 0, connected: 0, failed: 0, reconnects: 0, relayed: 0, seconds: 0 };
export type CallTotals = typeof noCalls;
export type Day = {
  day: string; views: number | null;
  seconds: number; recordings: number; characters: number; replies: number;
  chats: number; milliUsd: number; credits: number;
  calls: CallTotals | null; // null before call tracking began
  incidents: Partial<Record<Service, { kind: Issue; at: number; count: number }>>;
};
