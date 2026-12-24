// Visitors are anonymous, so usage limits count network addresses. Convex sets
// x-forwarded-for itself: a value the caller sends is replaced.
export function clientKey(headers: Headers): string {
  return network((headers.get("x-forwarded-for") ?? headers.get("cf-connecting-ip") ?? "").split(",")[0]);
}

// One home or phone gets a whole IPv6 /64 and can change address within it at
// will, so count the block. IPv4 stays exact.
export function network(address: string): string {
  const ip = address.trim().toLowerCase().split("%")[0];
  if (!ip) return "unknown";
  if (!ip.includes(":")) return ip;
  const mapped = /^(?:0*:)*:?(?:0*:)*ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (mapped) return mapped[1];
  const [head, tail] = ip.split("::");
  const groups = head ? head.split(":") : [];
  if (tail !== undefined) {
    const rest = tail ? tail.split(":") : [];
    // A dotted IPv4 ending fills two groups.
    const filled = groups.length + rest.length + (rest.at(-1)?.includes(".") ? 1 : 0);
    groups.push(...Array<string>(Math.max(0, 8 - filled)).fill("0"), ...rest);
  }
  return groups.slice(0, 4).map(g => g.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}
