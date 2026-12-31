"use client";

import { useEffect, useRef, useState } from "react";
import {
  CandlestickSeries,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";

type Candle = {
  time: UTCTimestamp;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

type Overlay = {
  top: number;
  bottom: number;
  start: UTCTimestamp;
  event: "Aucune cassure" | "Cassure récente" | "Mouvement étendu" | "Pullback observé" | "Pullback confirmé" | "Réintégration du range";
  eventTime: UTCTimestamp | null;
  eventPrice: number | null;
};

const intervals: Record<string, string> = { "5m": "5m", "15m": "15m", "1h": "1h", "4h": "4h" };

function analyseRange(candles: Candle[]): Overlay | null {
  if (candles.length < 35) return null;
  // Base pédagogique : 20 bougies de consolidation suivies de 10 bougies d'observation.
  const base = candles.slice(-30, -10);
  const later = candles.slice(-10);
  const top = Math.max(...base.map(c => c.high));
  const bottom = Math.min(...base.map(c => c.low));
  const height = top - bottom;
  if (!(height > 0)) return null;

  const avgCandle = base.reduce((sum, c) => sum + c.high - c.low, 0) / base.length;
  const tolerance = Math.max(avgCandle * 0.35, height * 0.08);
  const upperTests = base.filter(c => Math.abs(c.high - top) <= tolerance).length;
  const lowerTests = base.filter(c => Math.abs(c.low - bottom) <= tolerance).length;
  const highSlope = base[base.length - 1].high - base[0].high;
  const lowSlope = base[base.length - 1].low - base[0].low;
  const horizontal = Math.abs(highSlope) <= height * 0.35 && Math.abs(lowSlope) <= height * 0.35;
  const validRange = upperTests >= 2 && lowerTests >= 2 && horizontal && height >= avgCandle * 2;
  if (!validRange) return null;

  let event: Overlay["event"] = "Aucune cassure";
  let eventTime: UTCTimestamp | null = null;
  let eventPrice: number | null = null;
  const firstBreakIndex = later.findIndex(c => c.close > top || c.close < bottom);

  if (firstBreakIndex >= 0) {
    const breakout = later[firstBreakIndex];
    const bullish = breakout.close > top;
    const level = bullish ? top : bottom;
    eventTime = breakout.time;
    eventPrice = breakout.close;
    event = "Cassure récente";

    const after = later.slice(firstBreakIndex + 1);
    const invalid = after.find(c => bullish ? c.close <= top : c.close >= bottom);
    const retestIndex = after.findIndex(c =>
      bullish
        ? c.low <= level + tolerance && c.close > level
        : c.high >= level - tolerance && c.close < level
    );
    // Une réintégration ultérieure invalide la cassure, même si un retest avait été observé avant.
    if (invalid) {
      event = "Réintégration du range";
      eventTime = invalid.time;
      eventPrice = invalid.close;
    } else if (retestIndex >= 0) {
      const retest = after[retestIndex];
      const confirmed = bullish
        ? retest.close > retest.open && retest.close > level
        : retest.close < retest.open && retest.close < level;
      event = confirmed ? "Pullback confirmé" : "Pullback observé";
      eventTime = retest.time;
      eventPrice = level;
    } else if (Math.abs(breakout.close - level) > avgCandle) {
      event = "Mouvement étendu";
    }
  }

  return { top, bottom, start: base[0].time, event, eventTime, eventPrice };
}

export default function MarketChart({ symbol, interval }: { symbol: string; interval: string }) {
  const host = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [message, setMessage] = useState("Chargement des bougies…");
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [, setViewportVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setStatus("loading");
    setMessage("Chargement des bougies Binance…");
    const load = async () => {
      try {
        const response = await fetch(
          `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${intervals[interval] ?? "15m"}&limit=200`
        );
        if (!response.ok) throw new Error("Données de marché indisponibles");
        const rows = await response.json();
        const next: Candle[] = rows
          .filter((row: (string | number)[]) => Number(row[6]) < Date.now())
          .map((row: (string | number)[]) => ({
            time: Math.floor(Number(row[0]) / 1000) as UTCTimestamp,
            open: Number(row[1]),
            high: Number(row[2]),
            low: Number(row[3]),
            close: Number(row[4]),
            volume: Number(row[5]),
          }));
        if (!active || next.length < 25) return;
        setCandles(next);
        setOverlay(analyseRange(next));
        setStatus("ready");
      } catch (error) {
        if (active) {
          setMessage(error instanceof Error ? error.message : "Erreur de chargement");
          setStatus("error");
        }
      }
    };
    void load();
    const timer = window.setInterval(load, 60000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [symbol, interval]);

  useEffect(() => {
    if (!host.current || !candles.length) return;
    const element = host.current;
    const chart = createChart(element, {
      width: element.clientWidth,
      height: element.clientHeight,
      layout: { background: { color: "#ffffff" }, textColor: "#718096", fontFamily: "DM Sans, sans-serif" },
      grid: { vertLines: { color: "#f1f4f8" }, horzLines: { color: "#f1f4f8" } },
      rightPriceScale: { borderColor: "#e7edf4" },
      timeScale: { borderColor: "#e7edf4", timeVisible: true, secondsVisible: false },
      crosshair: { vertLine: { color: "#9bb8f3" }, horzLine: { color: "#9bb8f3" } },
    });
    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#16a37a",
      downColor: "#e36b70",
      borderUpColor: "#16a37a",
      borderDownColor: "#e36b70",
      wickUpColor: "#16a37a",
      wickDownColor: "#e36b70",
    });
    series.setData(candles);
    chart.timeScale().fitContent();
    chartRef.current = chart;
    seriesRef.current = series;
    // Recalcule les coordonnées SVG à chaque déplacement ou zoom du graphique.
    const refreshOverlay = () => setViewportVersion(version => version + 1);
    chart.timeScale().subscribeVisibleLogicalRangeChange(refreshOverlay);
    chart.timeScale().subscribeVisibleTimeRangeChange(refreshOverlay);
    element.addEventListener("pointerup", refreshOverlay);
    element.addEventListener("touchend", refreshOverlay);
    element.addEventListener("wheel", refreshOverlay, { passive: true });
    const observer = new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect;
      if (rect) {
        chart.applyOptions({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
        setDimensions({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
      }
    });
    observer.observe(element);
    setDimensions({ width: element.clientWidth, height: element.clientHeight });
    return () => {
      observer.disconnect();
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(refreshOverlay);
      chart.timeScale().unsubscribeVisibleTimeRangeChange(refreshOverlay);
      element.removeEventListener("pointerup", refreshOverlay);
      element.removeEventListener("touchend", refreshOverlay);
      element.removeEventListener("wheel", refreshOverlay);
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, [candles]);

  const priceY = overlay && seriesRef.current ? seriesRef.current.priceToCoordinate(overlay.top) : null;
  const bottomY = overlay && seriesRef.current ? seriesRef.current.priceToCoordinate(overlay.bottom) : null;
  const startX = overlay && chartRef.current ? chartRef.current.timeScale().timeToCoordinate(overlay.start) : null;
  const eventX = overlay?.eventTime && chartRef.current ? chartRef.current.timeScale().timeToCoordinate(overlay.eventTime) : null;
  const eventY = overlay?.eventPrice !== null && overlay?.eventPrice !== undefined && seriesRef.current
    ? seriesRef.current.priceToCoordinate(overlay.eventPrice)
    : null;
  const rangeVisible = priceY !== null && bottomY !== null;
  const drawingStartX = startX === null ? 0 : Math.max(0, startX);

  return (
    <div className="market-chart-shell">
      <div ref={host} className="market-chart" aria-label={`Graphique en chandeliers ${symbol}, unité ${interval}`} />
      {rangeVisible && dimensions.width > 0 && (
        <svg className="chart-drawings" width={dimensions.width} height={dimensions.height} aria-hidden="true">
          <rect x={drawingStartX} y={Math.min(priceY!, bottomY!)} width={Math.max(0, dimensions.width - drawingStartX - 58)} height={Math.abs(bottomY! - priceY!)} fill="#2563eb" fillOpacity="0.07" stroke="#2563eb" strokeDasharray="5 4" />
          <line x1={drawingStartX} x2={dimensions.width - 58} y1={priceY!} y2={priceY!} stroke="#d28b24" strokeWidth="1.5" />
          <line x1={startX!} x2={dimensions.width - 58} y1={bottomY!} y2={bottomY!} stroke="#2563eb" strokeWidth="1.5" />
          <text x={drawingStartX + 6} y={Math.max(13, priceY! - 7)} fill="#a66a12" fontSize="10">Résistance</text>
          <text x={startX! + 6} y={Math.min(dimensions.height - 8, bottomY! + 14)} fill="#2563eb" fontSize="10">Support</text>
          {eventX !== null && eventY !== null && (
            <>
              <circle cx={eventX} cy={eventY} r="5" fill="#2563eb" stroke="#fff" strokeWidth="2" />
              <text x={Math.min(dimensions.width - 145, eventX + 8)} y={Math.max(14, eventY - 10)} fill="#1d4ed8" fontSize="10" fontWeight="700">{overlay?.event}</text>
            </>
          )}
        </svg>
      )}
      <div className={`chart-connection ${status === "ready" ? "live" : status === "error" ? "error" : "reconnecting"}`}>
        <span />{status === "ready" ? "Données actualisées" : status === "error" ? message : "Chargement…"}
      </div>
      {overlay && <div className="chart-range-caption">
        <b>Range pédagogique</b>
        <span>Résistance : {overlay.top.toPrecision(6)}</span>
        <span>Support : {overlay.bottom.toPrecision(6)}</span>
        <strong>{overlay.event}</strong>
      </div>}
    </div>
  );
}
