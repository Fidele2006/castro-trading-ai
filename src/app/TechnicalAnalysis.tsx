"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, AlertCircle, RefreshCw } from "lucide-react";

type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };
type Snapshot = { candles: Candle[]; updatedAt: Date };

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
  if (avgLoss === 0) return 100;
  return 100 - 100 / (1 + avgGain / avgLoss);
}

function calculate(candles: Candle[]) {
  const closes = candles.map(c => c.close);
  const fast = ema(closes, 12), slow = ema(closes, 26);
  const macdLine = fast.map((value, i) => value - slow[i]);
  const signal = ema(macdLine, 9);
  const last = candles[candles.length - 1];
  const ema20 = ema(closes, 20).at(-1) ?? last.close;
  const ema50 = ema(closes, 50).at(-1) ?? last.close;
  const ema200 = ema(closes, 200).at(-1) ?? last.close;
  const rsiValue = rsi(closes);
  const tr = candles.slice(1).map((c, i) => Math.max(c.high - c.low, Math.abs(c.high - candles[i].close), Math.abs(c.low - candles[i].close)));
  const atr = tr.slice(-14).reduce((sum, value) => sum + value, 0) / Math.min(14, tr.slice(-14).length);
  const recent = candles.slice(-60);
  const support = Math.min(...recent.map(c => c.low));
  const resistance = Math.max(...recent.map(c => c.high));
  const rangeCandles = candles.slice(-20);
  const rangeLow = Math.min(...rangeCandles.map(c => c.low));
  const rangeHigh = Math.max(...rangeCandles.map(c => c.high));
  const rangeWidth = rangeHigh - rangeLow;
  const trend = last.close > ema20 && ema20 > ema50 ? "Structure orientée à la hausse" : last.close < ema20 && ema20 < ema50 ? "Structure orientée à la baisse" : "Structure mixte ou latérale";
  const range = atr > 0 && rangeWidth <= atr * 5 ? "Amplitude récente relativement resserrée" : "Amplitude récente plus étendue";
  return { price: last.close, ema20, ema50, ema200, rsiValue, macd: macdLine.at(-1) ?? 0, macdSignal: signal.at(-1) ?? 0, atr, support, resistance, trend, range };
}

function fmt(value: number | null) {
  if (value === null || !Number.isFinite(value)) return "—";
  return value < 1 ? value.toFixed(6) : value.toFixed(4);
}

export default function TechnicalAnalysis({ symbol, interval }: { symbol: string; interval: string }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        setError("");
        const response = await fetch(`https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&limit=200`);
        if (!response.ok) throw new Error("Données de chandeliers indisponibles");
        const rows = await response.json();
        const candles: Candle[] = rows.map((row: (string | number)[]) => ({ time: Number(row[0]), open: Number(row[1]), high: Number(row[2]), low: Number(row[3]), close: Number(row[4]), volume: Number(row[5]) }));
        if (active && candles.length >= 50) setSnapshot({ candles, updatedAt: new Date() });
        else if (active) throw new Error("Historique insuffisant pour calculer les indicateurs");
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Erreur de lecture des données");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const timer = window.setInterval(load, 60000);
    return () => { active = false; window.clearInterval(timer); };
  }, [symbol, interval]);

  const result = useMemo(() => snapshot ? calculate(snapshot.candles) : null, [snapshot]);
  return (
    <section className="panel technical-panel">
      <div className="panel-head"><div><span className="muted">MOTEUR PÉDAGOGIQUE</span><h3>Analyse technique · {symbol}</h3></div><Activity size={20} className="blue"/></div>
      {loading && !result && <p className="technical-state">Calcul des indicateurs en cours…</p>}
      {error && <p className="technical-error"><AlertCircle size={16}/>{error}. Réessaie dans un instant.</p>}
      {result && <>
        <div className="technical-summary"><span className="muted">LECTURE DE STRUCTURE</span><b>{result.trend}</b><p>{result.range}. Cette lecture décrit les dernières bougies et ne constitue pas une prévision.</p></div>
        <div className="technical-grid">
          <div className="technical-metric"><span>Dernier cours</span><b>{fmt(result.price)}</b></div>
          <div className="technical-metric"><span>RSI (14)</span><b>{result.rsiValue?.toFixed(2) ?? "—"}</b><small>Momentum</small></div>
          <div className="technical-metric"><span>EMA 20</span><b>{fmt(result.ema20)}</b></div>
          <div className="technical-metric"><span>EMA 50</span><b>{fmt(result.ema50)}</b></div>
          <div className="technical-metric"><span>EMA 200</span><b>{fmt(result.ema200)}</b></div>
          <div className="technical-metric"><span>ATR (14)</span><b>{fmt(result.atr)}</b><small>Volatilité</small></div>
          <div className="technical-metric"><span>MACD</span><b>{fmt(result.macd)}</b><small>Signal : {fmt(result.macdSignal)}</small></div>
          <div className="technical-metric"><span>Support observé</span><b>{fmt(result.support)}</b><small>60 dernières bougies</small></div>
          <div className="technical-metric"><span>Résistance observée</span><b>{fmt(result.resistance)}</b><small>60 dernières bougies</small></div>
        </div>
        <div className="technical-foot"><span>Données publiques Binance · {snapshot?.updatedAt.toLocaleTimeString("fr-FR")}</span><button onClick={() => window.location.reload()} aria-label="Actualiser la page"><RefreshCw size={14}/> Actualiser</button></div>
      </>}
      <p className="technical-disclaimer">Indicateurs calculés à partir des 200 dernières bougies. Les supports et résistances affichés sont des extrêmes de période, pas des niveaux garantis. Ces informations sont uniquement pédagogiques.</p>
    </section>
  );
}
