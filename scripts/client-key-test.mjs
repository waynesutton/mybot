import assert from "node:assert/strict";
import { clientKey, network } from "../convex/client.ts";

for (const [address, expected] of [
  ["203.0.113.7", "203.0.113.7"], [" 203.0.113.7 ", "203.0.113.7"], ["", "unknown"],
  ["2001:db8:1:2:a5d8:e379:297a:f822", "2001:db8:1:2::/64"],
  ["2001:0DB8:0001:0002::9", "2001:db8:1:2::/64"],
  ["2001:db8::1", "2001:db8:0:0::/64"], ["2001:db8:0:0:1:2:3:4", "2001:db8:0:0::/64"],
  ["2001:db8:1:3::1", "2001:db8:1:3::/64"], ["::1", "0:0:0:0::/64"], ["fe80::1%en0", "fe80:0:0:0::/64"],
  ["::ffff:203.0.113.7", "203.0.113.7"], ["0:0:0:0:0:ffff:203.0.113.7", "203.0.113.7"],
  ["64:ff9b::203.0.113.7", "64:ff9b:0:0::/64"],
]) assert.equal(network(address), expected, address);

assert.equal(clientKey(new Headers({ "x-forwarded-for": "2001:db8:1:2::5, 198.51.100.1" })), "2001:db8:1:2::/64");
assert.equal(clientKey(new Headers({ "cf-connecting-ip": "203.0.113.7" })), "203.0.113.7");
assert.equal(clientKey(new Headers()), "unknown");
console.log("One IPv6 home counts as one visitor. IPv4 stays exact.");
