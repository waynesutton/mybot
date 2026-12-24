// Count app loads without a visitor identifier or a referrer.
void fetch("/api/view", { method: "POST", credentials: "omit", referrerPolicy: "no-referrer" }).catch(() => {});
