// A signed-in boater's own wave and wind limits against the current readings.
// "Within" needs a reading for every limit they set: a missing one is unknown,
// never fine. Any reading over its limit still counts, whatever else is missing.
// Returns null with no limits, else { state: "over" | "within" | "unknown", over, missing }.
export function checkComfort(prefs, windKt, waveFt) {
  const limits = [["waves", prefs?.maxWaveFt, waveFt], ["wind", prefs?.maxWindKt, windKt]].filter(([, max]) => max != null);
  if (!limits.length) return null;
  const over = limits.filter(([, max, now]) => now != null && now > max).map(([k]) => k);
  const missing = limits.filter(([, , now]) => now == null).map(([k]) => k);
  return { state: over.length ? "over" : missing.length ? "unknown" : "within", over, missing };
}
