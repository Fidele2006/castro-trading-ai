const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const corePath = path.join(__dirname, "../src/app/technical-analysis-core.ts");
const source = fs.readFileSync(corePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const coreModule = { exports: {} };
new Function("exports", "require", "module", compiled)(coreModule.exports, require, coreModule);
const { calculate } = coreModule.exports;

function candle(index, close = 100, high = 101, low = 99) {
  return { time: index * 60_000, open: close, high, low, close, volume: 1000 };
}
function flatRange() {
  const base = Array.from({ length: 20 }, (_, i) => candle(i, 100, 100.2, 99.8));
  base[4] = candle(4, 100.8, 101, 100.6);
  base[5] = candle(5, 100.8, 101, 100.6);
  base[14] = candle(14, 99.2, 99.4, 99);
  base[15] = candle(15, 99.2, 99.4, 99);
  const observation = Array.from({ length: 10 }, (_, i) => candle(i + 20, 100, 100.2, 99.8));
  return [...base, ...observation];
}
function bullishBreakout() {
  const candles = flatRange();
  candles[29] = candle(29, 102, 103, 100);
  return candles;
}
function bearishBreakout() {
  const candles = flatRange();
  candles[29] = candle(29, 98, 100, 97);
  return candles;
}

test("un range horizontal sans cassure ne produit pas de figure confirmée", () => {
  const result = calculate(flatRange(), "15m");
  assert.equal(result.detected, false);
  assert.equal(result.status, "EN ATTENTE");
});

test("une clôture au-dessus du range est classée comme cassure haussière", () => {
  const result = calculate(bullishBreakout(), "5m");
  assert.equal(result.detected, true);
  assert.equal(result.direction, "haussière");
  assert.equal(result.name, "Cassure de range (20 bougies)");
  assert.equal(result.breakoutLevel, 101);
  assert.equal(result.retestState, "EN ATTENTE");
  assert.notEqual(result.status, "INVALIDÉE");
});

test("une clôture sous le range est classée comme cassure baissière", () => {
  const result = calculate(bearishBreakout(), "1h");
  assert.equal(result.detected, true);
  assert.equal(result.direction, "baissière");
  assert.equal(result.breakoutLevel, 99);
  assert.notEqual(result.status, "INVALIDÉE");
});

test("un retour clôturé dans l'ancien range est signalé comme réintégration", () => {
  const candles = flatRange();
  candles[28] = candle(28, 102, 103, 100);
  candles[29] = candle(29, 100, 101, 99);
  const result = calculate(candles, "15m");
  assert.equal(result.detected, true);
  assert.equal(result.retestState, "RÉINTÉGRATION");
  assert.equal(result.status, "EN ATTENTE");
});

test("le franchissement de la borne opposée invalide structurellement le range", () => {
  const candles = flatRange();
  candles[29] = candle(29, 102, 103, 100);
  candles.push(candle(30, 98, 100, 97));
  const result = calculate(candles, "15m");
  assert.equal(result.detected, true);
  assert.equal(result.retestState, "INVALIDÉ");
  assert.equal(result.status, "INVALIDÉE");
});

test("une contradiction d'indicateurs ne transforme pas une structure en invalidation", () => {
  const history = Array.from({ length: 30 }, (_, i) => candle(i, 90 + i / 3, 90 + i / 3 + 0.2, 90 + i / 3 - 0.2));
  const candles = [...history, ...flatRange()];
  candles[candles.length - 1] = candle(candles.length - 1, 98, 100, 97);
  const result = calculate(candles, "15m");
  assert.equal(result.detected, true);
  assert.ok(result.confirmations.some((item) => !item.ok));
  assert.notEqual(result.status, "INVALIDÉE");
  assert.notEqual(result.retestState, "INVALIDÉ");
});

test("les paramètres EMA restent propres à chaque timeframe", () => {
  const candles = flatRange();
  const m5 = calculate(candles, "5m");
  const h4 = calculate(candles, "4h");
  assert.deepEqual(m5.emaValues.map((item) => item.period), [9, 20, 50, 100, 200]);
  assert.deepEqual(h4.emaValues.map((item) => item.period), [21, 55, 100, 200, 400]);
});
