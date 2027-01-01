// A web address someone typed → a full http(s) URL, or "" if it isn't one.
// "www.marina.com/cam" gets https:// added. Anything else (other schemes,
// plain words, a user name or password in the address) is not a link.
export function webLink(value) {
  let v = String(value ?? "").trim();
  if (!v || /\s/.test(v)) return "";
  if (!/^https?:\/\//i.test(v)) {
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?([/?#]|$)/i.test(v)) return "";
    v = `https://${v}`;
  }
  try {
    const u = new URL(v);
    return /^https?:$/.test(u.protocol) && !u.username && !u.password && u.hostname.includes(".") ? u.href : "";
  } catch { return ""; }
}
