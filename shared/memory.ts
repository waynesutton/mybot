// IDs identify items inside a guest's collection. Only the server cookie grants access.
export const faces = ["auto", "feelings", "alloy", "person", "visor", "broski", "clay", "lumi", "visi", "sila", "2x", "aumi"] as const;
export type Face = typeof faces[number];
export type Profile = { id: string; name: string; face: Face };
export type Fact = { id: string; text: string; profile: string; updated: number };
export type Memory = {
  revision: number; expires: number; active: string; enabled: boolean;
  facts: Fact[]; profiles: Profile[]; semantic: boolean; available: boolean;
};
export type Change =
  | { op: "open" } | { op: "read" } | { op: "erase" }
  | { op: "recall"; enabled: boolean } | { op: "semantic"; enabled: boolean }
  | { op: "add"; text: string; profile: string }
  | { op: "edit"; id: string; text: string }
  | { op: "remove" | "select" | "drop"; id: string }
  | { op: "profile"; name: string; face: Face; id?: string };
