const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const corePath = path.join(__dirname, "../src/app/forex-analysis-core.ts");
const source = fs.readFileSync(corePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const coreModule = { exports: {} };
new Function("exports", "require", "module", compiled)(coreModule.exports, require, coreModule);
const { analyzeForex } = coreModule.exports;

function candle(index, close = 100, high = 100.2, low = 99.8) {
  return { time: index * 60_000, open: close, high, low, close, volume: 0 };
}
function flatRange() {
  const base = Array.from({ length: 20 }, (_, i) => candle(i));
  base[4] = candle(4, 100.8, 101, 100.6);
  base[5] = candle(5, 100.8, 101, 100.6);
  base[14] = candle(14, 99.2, 99.4, 99);
  base[15] = candle(15, 99.2, 99.4, 99);
  return [...Array.from({ length: 10 }, (_, i) => candle(i)), ...base, ...Array.from({ length: 10 }, (_, i) => candle(i + 30))];
}

test("un range horizontal sans cassure reste en observation", () => {
  const result = analyzeForex(flatRange());
  assert.equal(result.pattern, "Range");
  assert.equal(result.state, "Range en formation");
  assert.equal(result.rangeHigh, 101);
  assert.equal(result.rangeLow, 99);
});

test("une clôture au-dessus de la borne haute est détectée comme cassure", () => {
  const candles = flatRange();
  candles[39] = candle(39, 102, 103, 100);
  const result = analyzeForex(candles);
  assert.equal(result.pattern, "Cassure haussière du range");
  assert.equal(result.state, "Cassure observée");
});

test("un retour dans l'ancien range est affiché comme réintégration", () => {
  const candles = flatRange();
  candles[38] = candle(38, 102, 103, 100);
  candles[39] = candle(39, 100, 101, 99);
  const result = analyzeForex(candles);
  assert.equal(result.state, "Réintégration du range");
});

test("seul le franchissement de la borne opposée invalide la structure du range", () => {
  const candles = flatRange();
  candles[38] = candle(38, 102, 103, 100);
  candles[39] = candle(39, 98, 99, 97);
  const result = analyzeForex(candles);
  assert.equal(result.state, "Structure invalidée");
});

test("l'analyse Forex ne dépend d'aucun indicateur EMA, RSI ou MACD", () => {
  const result = analyzeForex(flatRange());
  assert.equal("emaValues" in result, false);
  assert.equal("rsiValue" in result, false);
  assert.equal("macd" in result, false);
});

function patternSeries(pointsHigh, pointsLow, length = 80) {
  const data = Array.from({ length }, (_, i) => candle(i, 104, 105, 103));
  for (const [i, price] of pointsHigh) {
    data[i-2] = candle(i-2, price-2, price-1.5, price-3);
    data[i-1] = candle(i-1, price-1, price-0.5, price-2);
    data[i] = candle(i, price-1, price, price-2);
    data[i+1] = candle(i+1, price-1, price-0.5, price-2);
    data[i+2] = candle(i+2, price-2, price-1.5, price-3);
  }
  for (const [i, price] of pointsLow) {
    data[i-2] = candle(i-2, price+2, price+3, price+1.5);
    data[i-1] = candle(i-1, price+1, price+2, price+0.5);
    data[i] = candle(i, price+1, price+2, price);
    data[i+1] = candle(i+1, price+1, price+2, price+0.5);
    data[i+2] = candle(i+2, price+2, price+3, price+1.5);
  }
  return data;
}

test("détecte une figure épaules-tête-épaules", () => {
  const data = patternSeries([[15,110],[32,115],[49,110]], [[23,100],[41,100]]);
  const result = analyzeForex(data);
  assert.equal(result.pattern, "Épaules-tête-épaules");
});

test("détecte une figure épaules-tête-épaules inversée", () => {
  const data = patternSeries([[23,110],[41,110]], [[15,100],[32,95],[49,100]]);
  const result = analyzeForex(data);
  assert.equal(result.pattern, "Épaules-tête-épaules inversées");
});

test("détecte un double sommet", () => {
  const data = patternSeries([[18,110],[42,110]], [[30,100]]);
  const result = analyzeForex(data);
  assert.equal(result.pattern, "Double sommet");
});

test("détecte un double creux", () => {
  const data = patternSeries([[30,110]], [[18,100],[42,100]]);
  const result = analyzeForex(data);
  assert.equal(result.pattern, "Double creux");
});
