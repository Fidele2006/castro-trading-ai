export type ForexCandle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type ForexReading = {
  trend: "Tendance haussière" | "Tendance baissière" | "Consolidation / range" | "Structure indéterminée";
  pattern: string;
  state: string;
  detail: string;
  rangeHigh: number | null;
  rangeLow: number | null;
  lastPrice: number;
  support: number;
  resistance: number;
  closedBars: number;
};

function pivots(candles: ForexCandle[], field: "high" | "low") {
  const out: number[] = [];
  for (let i = 2; i < candles.length - 2; i++) {
    const value = candles[i][field];
    const isPivot = field === "high"
      ? value > candles[i - 1].high && value > candles[i - 2].high && value >= candles[i + 1].high && value >= candles[i + 2].high
      : value < candles[i - 1].low && value < candles[i - 2].low && value <= candles[i + 1].low && value <= candles[i + 2].low;
    if (isPivot) out.push(i);
  }
  return out;
}

export function analyzeForex(candles: ForexCandle[]): ForexReading {
  if (candles.length < 35) throw new Error("Au moins 35 bougies clôturées sont nécessaires.");
  const last = candles[candles.length - 1];
  const recent = candles.slice(-60);
  const highs = pivots(candles.slice(-100), "high").map(i => i + Math.max(0, candles.length - 100));
  const lows = pivots(candles.slice(-100), "low").map(i => i + Math.max(0, candles.length - 100));

  let trend: ForexReading["trend"] = "Structure indéterminée";
  if (highs.length >= 2 && lows.length >= 2) {
    const h1 = candles[highs[highs.length - 2]].high;
    const h2 = candles[highs[highs.length - 1]].high;
    const l1 = candles[lows[lows.length - 2]].low;
    const l2 = candles[lows[lows.length - 1]].low;
    if (h2 > h1 && l2 > l1) trend = "Tendance haussière";
    else if (h2 < h1 && l2 < l1) trend = "Tendance baissière";
  }

  const base = candles.slice(-30, -10);
  const later = candles.slice(-10);
  const rangeHigh = Math.max(...base.map(c => c.high));
  const rangeLow = Math.min(...base.map(c => c.low));
  const height = rangeHigh - rangeLow;
  const averageCandle = base.reduce((sum, c) => sum + c.high - c.low, 0) / base.length;
  const tolerance = Math.max(averageCandle * 0.35, height * 0.08);
  const upperTests = base.filter(c => Math.abs(c.high - rangeHigh) <= tolerance).length;
  const lowerTests = base.filter(c => Math.abs(c.low - rangeLow) <= tolerance).length;
  const horizontal = Math.abs(base[base.length - 1].high - base[0].high) <= height * 0.35
    && Math.abs(base[base.length - 1].low - base[0].low) <= height * 0.35;
  const validRange = height > 0 && upperTests >= 2 && lowerTests >= 2 && horizontal && height >= averageCandle * 2;

  let pattern = "Aucune figure confirmée";
  let state = "En observation";
  let detail = "Le moteur attend une structure de prix suffisamment claire. Une absence de détection ne signifie pas qu'aucune figure n'existe.";
  let displayHigh: number | null = null;
  let displayLow: number | null = null;

  if (validRange) {
    displayHigh = rangeHigh;
    displayLow = rangeLow;
    trend = "Consolidation / range";
    pattern = "Range";
    const firstBreakIndex = later.findIndex(c => c.close > rangeHigh || c.close < rangeLow);
    if (firstBreakIndex < 0) {
      state = "Range en formation";
      detail = "Les clôtures restent dans les bornes observées. La zone est suivie séparément des autres figures.";
    } else {
      const breakout = later[firstBreakIndex];
      const bullish = breakout.close > rangeHigh;
      pattern = bullish ? "Cassure haussière du range" : "Cassure baissière du range";
      const after = later.slice(firstBreakIndex + 1);
      const oppositeBoundaryCrossed = after.some(c => bullish ? c.close < rangeLow : c.close > rangeHigh);
      const reentry = after.some(c => c.close >= rangeLow && c.close <= rangeHigh);
      if (oppositeBoundaryCrossed) {
        state = "Structure invalidée";
        detail = "Le prix a franchi la borne opposée du range. L'invalidation repose sur la structure du prix.";
      } else if (reentry) {
        state = "Réintégration du range";
        detail = "Le prix a clôturé de nouveau dans l'ancienne zone. Ce retour est distingué d'une invalidation structurelle.";
      } else {
        state = "Cassure observée";
        detail = "Une clôture est sortie de la zone. Le mouvement reste à observer ; une cassure isolée ne garantit pas sa poursuite.";
      }
    }
  } else if (trend !== "Structure indéterminée") {
    pattern = trend;
    state = "Structure directionnelle observée";
    detail = "Lecture fondée sur la succession récente des sommets et des creux, sans indicateur technique.";
  }

  return {
    trend,
    pattern,
    state,
    detail,
    rangeHigh: displayHigh,
    rangeLow: displayLow,
    lastPrice: last.close,
    support: Math.min(...recent.map(c => c.low)),
    resistance: Math.max(...recent.map(c => c.high)),
    closedBars: candles.length,
  };
}
