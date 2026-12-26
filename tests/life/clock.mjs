// Moves the clock for a test, on the server and in the test alike: NODE_OPTIONS="--import ./tests/life/clock.mjs" LIFE_TEST_NOW=2026-12-28T10:00:00Z
const at = Date.parse(process.env.LIFE_TEST_NOW ?? "");
if (at && process.env.CLAUDE_API_SECRET?.startsWith("test-")) {
  const Real = Date, off = at - Real.now(), now = Real.now.bind(Real);
  globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(now() + off); } static now() { return now() + off; } static UTC(...a) { return Real.UTC(...a); } static parse(a) { return Real.parse(a); } };
}
