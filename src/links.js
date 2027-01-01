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

// The same, for text with a link somewhere in it, as phone share buttons paste:
// "Marina cam: https://marina.com/cam" → the link. First http(s) address only.
export function findWebLink(text) {
  const whole = webLink(text);
  if (whole) return whole;
  const m = String(text ?? "").match(/https?:\/\/[^\s<>"']+/i);
  return m ? webLink(m[0].replace(/[)\].,;:!?]+$/, "")) : "";
}
