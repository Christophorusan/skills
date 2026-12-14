#!/usr/bin/env node
// Checks a draft message. Usage: node check-message.mjs "your draft"   (exit code 1 when a check fails)
const CHECKS = [
  ["No figures", t => !/\$\s?\d|\b\d+(\.\d+)?\s?(k|m|b|%)\b|\b\d{3,}\b/i.test(t), "Don't quote numbers or positions. Ask how they trade instead."],
  ["No promised returns", t => !/\b(apy|apr|guarantee[ds]?|risk[- ]free|can'?t lose)\b/i.test(t), "No yields or guarantees."],
  ["One question", t => (t.match(/\?/g) || []).length <= 1, "Ask one question at a time."],
  ["Short", t => t.length <= 300, "Keep it under 300 characters."],
];
export function check(text) { return CHECKS.map(([name, ok, why]) => ({ name, ok: ok(text), why })); }
if (import.meta.url === `file://${process.argv[1]}`) {
  const res = check(process.argv.slice(2).join(" "));
  for (const r of res) console.log(`${r.ok ? "ok  " : "FAIL"} ${r.name}${r.ok ? "" : " · " + r.why}`);
  process.exit(res.every(r => r.ok) ? 0 : 1);
}
