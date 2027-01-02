export type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };
export type Snapshot = { candles: Candle[]; updatedAt: Date };

function ema(values: number[], period: number): number[] {
  const out: number[] = [];
  const k = 2 / (period + 1);
  let previous = values[0] ?? 0;
  values.forEach((value, index) => {
    previous = index === 0 ? value : value * k + previous * (1 - k);
    out.push(previous);
  });
  return out;
}

function rsi(values: number[], period = 14): number | null {
  if (values.length <= period) return null;
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const change = values[i] - values[i - 1];
    if (change > 0) gains += change; else losses -= change;
  }
  let avgGain = gains / period, avgLoss = losses / period;
  for (let i = period + 1; i < values.length; i++) {
    const change = values[i] - values[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(change, 0)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(-change, 0)) / period;
  }
  if (avgLoss === 0) return avgGain === 0 ? 50 : 100;
  return 100 - 100 / (1 + avgGain / avgLoss);
}

type Confirmation = { label: string; ok: boolean; detail: string };
export type PatternCheck = {
  detected: boolean;
  direction: "haussière" | "baissière" | null;
  name: string;
  status: "VALIDÉE" | "INVALIDÉE" | "EN ATTENTE";
  confirmations: Confirmation[];
  price: number;
  rsiValue: number | null;
  macd: number;
  macdSignal: number;
  emaValues: Array<{ period: number; value: number }>;
  emaStructure: string;
  support: number;
  resistance: number;
  range: string;
  breakoutLevel: number | null;
  retestState: "NON OBSERVÉ" | "EN ATTENTE" | "EN COURS" | "RÉINTÉGRATION" | "CONFIRMÉ" | "INVALIDÉ";
  trend: TrendReading;
};

function rangeHighSafe(candles: Candle[]): number {
  return Math.max(...candles.map(c => c.high));
}

export type TrendReading = {
  direction: "haussière" | "baissière" | "neutre";
  structure: string;
  higherHighs: number;
  higherLows: number;
  lowerHighs: number;
  lowerLows: number;
  confidence: "faible" | "modérée" | "élevée";
};

export function detectTrend(candles: Candle[]): TrendReading {
  const sample = candles.slice(-100);
  const highs: number[] = [], lows: number[] = [];
  for (let i = 2; i < sample.length - 2; i++) {
    const c = sample[i];
    if ([1, 2].every(n => c.high > sample[i - n].high && c.high >= sample[i + n].high)) highs.push(c.high);
    if ([1, 2].every(n => c.low < sample[i - n].low && c.low <= sample[i + n].low)) lows.push(c.low);
  }
  const countMoves = (values: number[]) => {
    const recent = values.slice(-4);
    let rising = 0, falling = 0;
    for (let i = 1; i < recent.length; i++) {
      if (recent[i] > recent[i - 1]) rising++;
      else if (recent[i] < recent[i - 1]) falling++;
    }
    return { rising, falling };
  };
  const h = countMoves(highs), l = countMoves(lows);
  const higherHighs = h.rising, lowerHighs = h.falling;
  const higherLows = l.rising, lowerLows = l.falling;
  const bullish = higherHighs >= 2 && higherLows >= 2;
  const bearish = lowerHighs >= 2 && lowerLows >= 2;
  const direction = bullish && !bearish ? "haussière" : bearish && !bullish ? "baissière" : "neutre";
  const structure = direction === "haussière" ? "Sommets et creux ascendants"
    : direction === "baissière" ? "Sommets et creux descendants" : "Structure mixte ou latérale";
  const evidence = direction === "neutre" ? Math.max(higherHighs, higherLows, lowerHighs, lowerLows)
    : Math.min(direction === "haussière" ? higherHighs : lowerHighs, direction === "haussière" ? higherLows : lowerLows);
  const confidence = evidence >= 3 ? "élevée" : evidence >= 2 ? "modérée" : "faible";
  return { direction, structure, higherHighs, higherLows, lowerHighs, lowerLows, confidence };
}

export function calculate(candles: Candle[], interval: string): PatternCheck {
  const closes = candles.map(c => c.close);
  const emaPeriods: Record<string, number[]> = { "5m": [9,20,50,100,200], "15m": [10,21,50,100,200], "1h": [20,50,100,200,400], "4h": [21,55,100,200,400] };
  const selectedEmaPeriods = emaPeriods[interval] ?? emaPeriods["15m"];
  const emaValues = selectedEmaPeriods.map(period => ({ period, value: ema(closes, period).at(-1) ?? closes.at(-1) ?? 0 }));
  const fast = ema(closes, 12), slow = ema(closes, 26);
  const macdLine = fast.map((value, i) => value - slow[i]);
  const signal = ema(macdLine, 9);
  const last = candles[candles.length - 1];
  const rsiValue = rsi(closes);
  const tr = candles.slice(1).map((c, i) => Math.max(c.high - c.low, Math.abs(c.high - candles[i].close), Math.abs(c.low - candles[i].close)));
  const recentTR = tr.slice(-14);
  const atr = recentTR.reduce((sum, value) => sum + value, 0) / Math.max(1, recentTR.length);

  // Détection pédagogique des doubles sommets / doubles creux sur les 100 dernières bougies.
  // Les deux pivots doivent être proches, espacés et suivis d'une clôture qui franchit la ligne de cou.
  const windowStart = Math.max(0, candles.length - 100);
  const windowCandles = candles.slice(windowStart);
  const pivotHighs: number[] = [];
  const pivotLows: number[] = [];
  for (let i = 2; i < windowCandles.length - 2; i++) {
    const current = windowCandles[i];
    if ([1, 2].every(offset => current.high > windowCandles[i - offset].high && current.high >= windowCandles[i + offset].high)) pivotHighs.push(i);
    if ([1, 2].every(offset => current.low < windowCandles[i - offset].low && current.low <= windowCandles[i + offset].low)) pivotLows.push(i);
  }

  let chartPattern: { name: string; direction: "haussière" | "baissière"; level: number } | null = null;
  const similarityLimit = Math.max(atr * 0.6, last.close * 0.0015);
  const previousClose = candles.at(-2)?.close ?? last.close;
  const recentCross = (level: number, side: "haussière" | "baissière", afterIndex = -1) => {
    const from = Math.max(1, candles.length - 12, afterIndex + 1);
    for (let index = from; index < candles.length; index++) {
      const before = candles[index - 1].close;
      const after = candles[index].close;
      if (side === "haussière" ? before <= level && after > level : before >= level && after < level) return index;
    }
    return -1;
  };

  for (let a = pivotHighs.length - 1; a >= 0 && !chartPattern; a--) {
    const first = pivotHighs[a];
    for (let b = pivotHighs.length - 1; b > a; b--) {
      const second = pivotHighs[b];
      const gap = second - first;
      if (gap < 8 || gap > 60) continue;
      const firstHigh = windowCandles[first].high;
      const secondHigh = windowCandles[second].high;
      if (Math.abs(firstHigh - secondHigh) > similarityLimit) continue;
      const neckline = Math.min(...windowCandles.slice(first + 1, second).map(c => c.low));
      const brokeNeckline = recentCross(neckline, "baissière", windowStart + second) >= 0;
      if (brokeNeckline) { chartPattern = { name: "Double sommet", direction: "baissière", level: neckline }; break; }
    }
  }

  for (let a = pivotLows.length - 1; a >= 0 && !chartPattern; a--) {
    const first = pivotLows[a];
    for (let b = pivotLows.length - 1; b > a; b--) {
      const second = pivotLows[b];
      const gap = second - first;
      if (gap < 8 || gap > 60) continue;
      const firstLow = windowCandles[first].low;
      const secondLow = windowCandles[second].low;
      if (Math.abs(firstLow - secondLow) > similarityLimit) continue;
      const neckline = Math.max(...windowCandles.slice(first + 1, second).map(c => c.high));
      const brokeNeckline = recentCross(neckline, "haussière", windowStart + second) >= 0;
      if (brokeNeckline) { chartPattern = { name: "Double creux", direction: "haussière", level: neckline }; break; }
    }
  }

  // Détection pédagogique de l'épaule-tête-épaule et de sa version inversée.
  if (!chartPattern) {
    for (let i = pivotHighs.length - 3; i >= 0 && !chartPattern; i--) {
      const left = pivotHighs[i], head = pivotHighs[i + 1], right = pivotHighs[i + 2];
      if (head - left < 4 || right - head < 4 || right - left > 70) continue;
      const lh = windowCandles[left].high, hh = windowCandles[head].high, rh = windowCandles[right].high;
      const shouldersClose = Math.abs(lh - rh) <= Math.max(atr, last.close * 0.003);
      if (hh > Math.max(lh, rh) + atr * 0.5 && shouldersClose) {
        const neckline = (Math.min(...windowCandles.slice(left + 1, head).map(c => c.low)) + Math.min(...windowCandles.slice(head + 1, right).map(c => c.low))) / 2;
        if (recentCross(neckline, "baissière", windowStart + right) >= 0) chartPattern = { name: "Épaule-tête-épaule", direction: "baissière", level: neckline };
      }
    }
  }
  if (!chartPattern) {
    for (let i = pivotLows.length - 3; i >= 0 && !chartPattern; i--) {
      const left = pivotLows[i], head = pivotLows[i + 1], right = pivotLows[i + 2];
      if (head - left < 4 || right - head < 4 || right - left > 70) continue;
      const ll = windowCandles[left].low, hl = windowCandles[head].low, rl = windowCandles[right].low;
      const shouldersClose = Math.abs(ll - rl) <= Math.max(atr, last.close * 0.003);
      if (hl < Math.min(ll, rl) - atr * 0.5 && shouldersClose) {
        const neckline = (Math.max(...windowCandles.slice(left + 1, head).map(c => c.high)) + Math.max(...windowCandles.slice(head + 1, right).map(c => c.high))) / 2;
        if (recentCross(neckline, "haussière", windowStart + right) >= 0) chartPattern = { name: "Épaule-tête-épaule inversée", direction: "haussière", level: neckline };
      }
    }
  }

  // Triangles : convergence approximative des pivots récents, puis clôture hors de la zone.
  if (!chartPattern && pivotHighs.length >= 3 && pivotLows.length >= 3) {
    const highs = pivotHighs.slice(-4), lows = pivotLows.slice(-4);
    const slope = (indices: number[], field: "high" | "low") => {
      const first = indices[0], lastIndex = indices[indices.length - 1];
      return (windowCandles[lastIndex][field] - windowCandles[first][field]) / Math.max(1, lastIndex - first);
    };
    const highSlope = slope(highs, "high"), lowSlope = slope(lows, "low");
    const highNow = windowCandles[highs[highs.length - 1]].high + highSlope * (windowCandles.length - 1 - highs[highs.length - 1]);
    const lowNow = windowCandles[lows[lows.length - 1]].low + lowSlope * (windowCandles.length - 1 - lows[lows.length - 1]);
    const touchTolerance = Math.max(atr * 0.35, last.close * 0.001);
    const boundaryTouches = (indices: number[], field: "high" | "low", slopeValue: number) => {
      const anchor = indices[0], anchorPrice = windowCandles[anchor][field];
      return indices.filter(index => Math.abs(windowCandles[index][field] - (anchorPrice + slopeValue * (index - anchor))) <= touchTolerance).length;
    };
    const highTouches = boundaryTouches(highs, "high", highSlope);
    const lowTouches = boundaryTouches(lows, "low", lowSlope);
    const latestPivot = windowStart + Math.max(highs[highs.length - 1], lows[lows.length - 1]);
    const widthAtStart = windowCandles[highs[0]].high - windowCandles[lows[0]].low;
    const converging = highSlope < 0 && lowSlope > 0 && highNow > lowNow
      && highNow - lowNow < widthAtStart * 0.85 && highTouches >= 3 && lowTouches >= 3;
    const ascending = Math.abs(highSlope) <= atr * 0.015 && lowSlope > 0 && highTouches >= 3 && lowTouches >= 3;
    const descending = highSlope < 0 && Math.abs(lowSlope) <= atr * 0.015 && highTouches >= 3 && lowTouches >= 3;
    if (converging && recentCross(highNow, "haussière", latestPivot) >= 0) chartPattern = { name: "Triangle symétrique · sortie haute", direction: "haussière", level: highNow };
    else if (converging && recentCross(lowNow, "baissière", latestPivot) >= 0) chartPattern = { name: "Triangle symétrique · sortie basse", direction: "baissière", level: lowNow };
    else if (ascending && recentCross(highNow, "haussière", latestPivot) >= 0) chartPattern = { name: "Triangle ascendant", direction: "haussière", level: highNow };
    else if (descending && recentCross(lowNow, "baissière", latestPivot) >= 0) chartPattern = { name: "Triangle descendant", direction: "baissière", level: lowNow };
  }

  // Biseaux ascendants et descendants : deux bornes convergentes orientées dans le même sens.
  // La figure n'est retenue qu'après une clôture qui franchit sa borne opposée.
  if (!chartPattern && pivotHighs.length >= 3 && pivotLows.length >= 3) {
    const highs = pivotHighs.slice(-4), lows = pivotLows.slice(-4);
    const slope = (indices: number[], field: "high" | "low") => {
      const first = indices[0], lastIndex = indices[indices.length - 1];
      return (windowCandles[lastIndex][field] - windowCandles[first][field]) / Math.max(1, lastIndex - first);
    };
    const highSlope = slope(highs, "high");
    const lowSlope = slope(lows, "low");
    const highLast = highs[highs.length - 1];
    const lowLast = lows[lows.length - 1];
    const highNow = windowCandles[highLast].high + highSlope * (windowCandles.length - 1 - highLast);
    const lowNow = windowCandles[lowLast].low + lowSlope * (windowCandles.length - 1 - lowLast);
    const widthNow = highNow - lowNow;
    const recentWidth = Math.max(0, windowCandles[highLast].high - windowCandles[lowLast].low);
    const converging = widthNow > 0 && widthNow < recentWidth * 0.9 && widthNow < last.close * 0.08;
    const risingWedge = converging && highSlope > 0 && lowSlope > highSlope;
    const fallingWedge = converging && highSlope < 0 && lowSlope < 0 && highSlope < lowSlope;
    if (risingWedge && recentCross(lowNow, "baissière", windowStart + Math.max(highLast, lowLast)) >= 0) {
      chartPattern = { name: "Biseau ascendant · cassure basse", direction: "baissière", level: lowNow };
    } else if (fallingWedge && recentCross(highNow, "haussière", windowStart + Math.max(highLast, lowLast)) >= 0) {
      chartPattern = { name: "Biseau descendant · cassure haute", direction: "haussière", level: highNow };
    }
  }

  // Drapeau / fanion : impulsion préalable, consolidation courte et sortie de la zone.
  if (!chartPattern && candles.length >= 40) {
    const impulse = candles.slice(-30, -15);
    const pause = candles.slice(-15, -1);
    const impulseMove = impulse[impulse.length - 1].close - impulse[0].open;
    const pauseHigh = Math.max(...pause.map(c => c.high));
    const pauseLow = Math.min(...pause.map(c => c.low));
    const pauseRange = pauseHigh - pauseLow;
    const impulseSize = Math.abs(impulseMove);
    const pauseHighs = pause.map(c => c.high), pauseLows = pause.map(c => c.low);
    const slopeOf = (values: number[]) => (values[values.length - 1] - values[0]) / Math.max(1, values.length - 1);
    const upperSlope = slopeOf(pauseHighs), lowerSlope = slopeOf(pauseLows);
    const parallelChannel = Math.abs(upperSlope - lowerSlope) <= atr * 0.025
      && Math.abs(upperSlope) <= atr * 0.08 && Math.abs(lowerSlope) <= atr * 0.08;
    const convergingPause = upperSlope < 0 && lowerSlope > 0
      && pauseHighs.at(-1)! - pauseLows.at(-1)! < (pauseHighs[0] - pauseLows[0]) * 0.8;
    const compactPause = impulseSize > atr * 3 && pauseRange < impulseSize * 0.65 && (parallelChannel || convergingPause);
    const figureType = convergingPause ? "Fanion" : "Drapeau";
    const bullishFlag = impulseMove > 0 && last.close > pauseHigh && previousClose <= pauseHigh;
    const bearishFlag = impulseMove < 0 && last.close < pauseLow && previousClose >= pauseLow;
    if (compactPause && bullishFlag) chartPattern = { name: figureType + " haussier", direction: "haussière", level: pauseHigh };
    else if (compactPause && bearishFlag) chartPattern = { name: figureType + " baissier", direction: "baissière", level: pauseLow };
  }

  // Même méthode que le graphique : 20 bougies de consolidation puis 10 bougies d'observation.
  const rangeBase = candles.slice(-30, -10);
  const rangeLater = candles.slice(-10);
  const rangeHigh = rangeBase.length ? Math.max(...rangeBase.map(c => c.high)) : 0;
  const rangeLow = rangeBase.length ? Math.min(...rangeBase.map(c => c.low)) : 0;
  const rangeHeight = rangeHigh - rangeLow;
  const averageRangeCandle = rangeBase.reduce((sum, c) => sum + c.high - c.low, 0) / Math.max(1, rangeBase.length);
  const rangeTolerance = Math.max(averageRangeCandle * 0.35, rangeHeight * 0.08);
  const upperTests = rangeBase.filter(c => Math.abs(c.high - rangeHigh) <= rangeTolerance).length;
  const lowerTests = rangeBase.filter(c => Math.abs(c.low - rangeLow) <= rangeTolerance).length;
  const horizontalRange = rangeBase.length === 20
    && Math.abs(rangeBase[19].high - rangeBase[0].high) <= rangeHeight * 0.35
    && Math.abs(rangeBase[19].low - rangeBase[0].low) <= rangeHeight * 0.35;
  const validRange = rangeHeight > 0 && upperTests >= 2 && lowerTests >= 2 && horizontalRange && rangeHeight >= averageRangeCandle * 2;
  const firstRangeBreak = validRange ? rangeLater.find(c => c.close > rangeHigh || c.close < rangeLow) : undefined;
  const bullishBreakout = Boolean(firstRangeBreak && firstRangeBreak.close > rangeHigh);
  const bearishBreakout = Boolean(firstRangeBreak && firstRangeBreak.close < rangeLow);
  const rangeBreakout = bullishBreakout || bearishBreakout;
  const rangeLevel = bullishBreakout ? rangeHigh : bearishBreakout ? rangeLow : null;
  const detected = Boolean(chartPattern) || rangeBreakout;
  const direction = chartPattern?.direction ?? (bullishBreakout ? "haussière" : bearishBreakout ? "baissière" : null);
  const patternName = chartPattern?.name ?? "Cassure de range (20 bougies)";
  const breakoutLevel = chartPattern?.level ?? rangeLevel;

  const macd = macdLine.at(-1) ?? 0;
  const macdSignal = signal.at(-1) ?? 0;
  const histogram = macd - macdSignal;
  const orderedEma = emaValues.map(item => item.value);
  const emaUp = last.close > orderedEma[0] && orderedEma.every((value, index) => index === 0 || orderedEma[index - 1] > value);
  const emaDown = last.close < orderedEma[0] && orderedEma.every((value, index) => index === 0 || orderedEma[index - 1] < value);
  const emaStructure = emaUp ? "Alignement haussier des cinq EMA" : emaDown ? "Alignement baissier des cinq EMA" : "Alignement mixte des cinq EMA";
  const rsiCompatible = direction === "haussière" ? rsiValue !== null && rsiValue > 50 : direction === "baissière" ? rsiValue !== null && rsiValue < 50 : false;
  const macdCompatible = direction === "haussière" ? macd > macdSignal && histogram > 0 : direction === "baissière" ? macd < macdSignal && histogram < 0 : false;
  const emaCompatible = direction === "haussière" ? emaUp : direction === "baissière" ? emaDown : false;

  const confirmations: Confirmation[] = direction ? [
    { label: "RSI (14)", ok: rsiCompatible, detail: rsiValue === null ? "Données insuffisantes" : `RSI à ${rsiValue.toFixed(2)} · seuil directionnel 50` },
    { label: "MACD", ok: macdCompatible, detail: `MACD ${fmt(macd)} · signal ${fmt(macdSignal)}` },
    { label: "Cinq EMA", ok: emaCompatible, detail: `${emaStructure} · EMA ${selectedEmaPeriods.join(" / ")}` }
  ] : [];
  let retestState: PatternCheck["retestState"] = "NON OBSERVÉ";
  if (detected && direction && breakoutLevel !== null) {
    const crossIndex = recentCross(breakoutLevel, direction);
    if (crossIndex >= 0) {
      const later = candles.slice(crossIndex + 1);
      const isRangeBreakout = !chartPattern && rangeBreakout;
      // Une réintégration temporaire de l'ancienne zone correspond au pullback,
      // pas à une invalidation automatique.
      const invalidationLevel = isRangeBreakout
        ? (direction === "haussière" ? rangeLow : rangeHigh)
        : breakoutLevel + (direction === "haussière" ? -1.5 : 1.5) * atr;
      const structurallyBroken = later.some(c =>
        direction === "haussière" ? c.close < invalidationLevel : c.close > invalidationLevel
      );
      const tolerance = Math.max(atr * 0.15, Math.abs(breakoutLevel) * 0.0005);
      const retestIndex = later.findIndex(c =>
        direction === "haussière" ? c.low <= breakoutLevel + tolerance : c.high >= breakoutLevel - tolerance
      );
      // Le range possède ses propres états : une clôture revenue entre ses deux bornes
      // est une réintégration, pas une invalidation tant que la borne opposée tient.
      const rangeReentry = isRangeBreakout && later.some(c =>
        c.close <= rangeHigh && c.close >= rangeLow
      );
      if (structurallyBroken) {
        retestState = "INVALIDÉ";
      } else if (isRangeBreakout && rangeReentry) {
        retestState = "RÉINTÉGRATION";
      } else if (retestIndex >= 0) {
        const reaction = later.slice(retestIndex + 1).at(-1) ?? later[retestIndex];
        const reactionConfirmed = direction === "haussière"
          ? reaction.close > breakoutLevel && reaction.close > reaction.open
          : reaction.close < breakoutLevel && reaction.close < reaction.open;
        retestState = reactionConfirmed ? "CONFIRMÉ" : "EN COURS";
      } else {
        retestState = "EN ATTENTE";
      }
    }
  }
  // Les indicateurs restent informatifs : ils ne peuvent jamais invalider une structure.
  // Seule l'évolution du prix au-delà de la borne structurelle peut invalider la configuration.
  const status = !detected ? "EN ATTENTE" : retestState === "INVALIDÉ" ? "INVALIDÉE" : retestState === "CONFIRMÉ" ? "VALIDÉE" : "EN ATTENTE";
  const recent = candles.slice(-60);
  const support = Math.min(...recent.map(c => c.low));
  const resistance = Math.max(...recent.map(c => c.high));
  const range = (rangeHigh - rangeLow) / Math.max(last.close, 1e-12) <= 0.015 ? "Amplitude récente relativement resserrée" : "Amplitude récente plus étendue";

  return { detected, direction, name: patternName, status, confirmations, price: last.close, emaValues, emaStructure, rsiValue, macd, macdSignal, support, resistance, range, breakoutLevel, retestState, trend: detectTrend(candles) };
}

export function fmt(value: number | null) {
  if (value === null || !Number.isFinite(value)) return "—";
  return value < 1 ? value.toFixed(6) : value.toFixed(4);
}
