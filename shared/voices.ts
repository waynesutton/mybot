// ElevenLabs stock voices Avatar may speak with. The browser sends an id from this list and the server looks up the provider's own
// id, so a request can never pick a voice outside it. ElevenLabs has one older stock voice, Bill.
export const VOICES = [
  { id: "jessica", name: "Jessica", group: "Women", note: "Young, playful", key: "cgSgspJ2msm6clMCkdW9" },
  { id: "laura", name: "Laura", group: "Women", note: "Young, quirky", key: "FGY2WhTYpPnrIDTdsKH5" },
  { id: "sarah", name: "Sarah", group: "Women", note: "Young, confident", key: "EXAVITQu4vr4xnSDxMaL" },
  { id: "matilda", name: "Matilda", group: "Women", note: "Middle-aged, upbeat", key: "XrExE9yKIg1WjnnlVkGX" },
  { id: "alice", name: "Alice", group: "Women", note: "Middle-aged, British", key: "Xb7hH8MSUJpSbSDYk0k2" },
  { id: "will", name: "Will", group: "Men", note: "Young, relaxed", key: "bIHbv24MWmeRgasZH58o" },
  { id: "chris", name: "Chris", group: "Men", note: "Middle-aged, casual", key: "iP95p4xoKVk53GoZ742B" },
  { id: "brian", name: "Brian", group: "Men", note: "Middle-aged, deep", key: "nPczCjzI2devNBz1zQrb" },
  { id: "george", name: "George", group: "Men", note: "Middle-aged, British", key: "JBFqnCBsd6RMkjVDRZzb" },
  { id: "bill", name: "Bill", group: "Men", note: "Older, wise", key: "pqHfZKP75CvOlQylNhV4" },
  { id: "river", name: "River", group: "Neutral", note: "Middle-aged, calm", key: "SAz9YHcvj6GT2YYXdXww" },
] as const;
export type AvatarVoice = typeof VOICES[number];
export type VoiceId = AvatarVoice["id"];
export const defaultVoice = VOICES[0];
export const findVoice = (id: unknown): AvatarVoice | undefined => VOICES.find(v => v.id === id);
