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
};

type RangeOverlay = {
  high: number;
  low: number;
  start: UTCTimestamp;
  breakoutTime: UTCTimestamp | null;
  breakoutPrice: number | null;
  event: "Range observé" | "Cassure haussière" | "Cassure baissière" | "Réintégration du range" | "Retest observé";
};

function detectRange(candles: Candle[]): RangeOverlay | null {
  if (candles.length < 35) return null;
  const base = candles.slice(-30, -10);
  const later = candles.slice(-10);
  const high = Math.max(...base.map(c => c.high));
  const low = Math.min(...base.map(c => c.low));
  const height = high - low;
  if (!(height > 0)) return null;

  const average = base.reduce((sum, c) => sum + c.high - c.low, 0) / base.length;
  const tolerance = Math.max(average * 0.35, height * 0.08);
  const upperTouches = base.filter(c => Math.abs(c.high - high) <= tolerance).length;
  const lowerTouches = base.filter(c => Math.abs(c.low - low) <= tolerance).length;
  const horizontal = Math.abs(base[base.length - 1].high - base[0].high) <= height * 0.35
    && Math.abs(base[base.length - 1].low - base[0].low) <= height * 0.35;
  if (upperTouches < 2 || lowerTouches < 2 || !horizontal || height < average * 2) return null;

  const firstBreak = later.findIndex(c => c.close > high || c.close < low);
  if (firstBreak < 0) {
    return { high, low, start: base[0].time, breakoutTime: null, breakoutPrice: null, event: "Range observé" };
  }
  const breakout = later[firstBreak];
  const bullish = breakout.close > high;
  const after = later.slice(firstBreak + 1);
  const reentry = after.find(c => c.close >= low && c.close <= high);
  if (reentry) {
    return { high, low, start: base[0].time, breakoutTime: reentry.time, breakoutPrice: reentry.close, event: "Réintégration du range" };
  }
  const retest = after.find(c => bullish
    ? c.low <= high + tolerance && c.close > high
    : c.high >= low - tolerance && c.close < low);
  if (retest) {
    return { high, low, start: base[0].time, breakoutTime: retest.time, breakoutPrice: bullish ? high : low, event: "Retest observé" };
  }
  return {
    high, low, start: base[0].time, breakoutTime: breakout.time, breakoutPrice: breakout.close,
    event: bullish ? "Cassure haussière" : "Cassure baissière",
  };
}

export default function ForexChart({ symbol, interval }: { symbol: string; interval: string }) {
  const host = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [message, setMessage] = useState("Chargement des bougies Biquote…");
  const [range, setRange] = useState<RangeOverlay | null>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [, setViewportVersion] = useState(0);

  useEffect(() => {
    let active = true;
    let loading = false;
    const load = async () => {
      if (loading) return;
      loading = true;
      try {
        const response = await fetch(
          `/api/forex/ohlc?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}`,
          { cache: "no-store" },
        );
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Données Forex indisponibles.");
        const next: Candle[] = payload.bars.map((bar: any) => ({
          time: Number(bar.time) as UTCTimestamp,
          open: Number(bar.open),
          high: Number(bar.high),
          low: Number(bar.low),
          close: Number(bar.close),
        })).filter((c: Candle) => Number.isFinite(c.time) && [c.open, c.high, c.low, c.close].every(Number.isFinite)
          && c.high >= Math.max(c.open, c.close, c.low) && c.low <= Math.min(c.open, c.close, c.high))
          .sort((a: Candle, b: Candle) => Number(a.time) - Number(b.time))
          .filter((c: Candle, i: number, all: Candle[]) => i === 0 || Number(c.time) > Number(all[i - 1].time));
        if (next.length < 35) throw new Error("Historique insuffisant : au moins 35 bougies valides sont nécessaires.");
        if (!active) return;
        setCandles(next);
        setRange(detectRange(next));
        setState("ready");
        setMessage("");
      } catch (error) {
        if (active) {
          setState("error");
          setMessage(error instanceof Error ? error.message : "Erreur de chargement Forex.");
        }
      } finally {
        loading = false;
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
      upColor: "#16a37a", downColor: "#e36b70",
      borderUpColor: "#16a37a", borderDownColor: "#e36b70",
      wickUpColor: "#16a37a", wickDownColor: "#e36b70",
    });
    series.setData(candles);
    chart.timeScale().fitContent();
    chartRef.current = chart;
    seriesRef.current = series;
    const refreshOverlay = () => setViewportVersion(version => version + 1);
    chart.timeScale().subscribeVisibleLogicalRangeChange(refreshOverlay);
    chart.timeScale().subscribeVisibleTimeRangeChange(refreshOverlay);
    const observer = new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect;
      if (rect) {
        const width = Math.floor(rect.width);
        const height = Math.floor(rect.height);
        chart.applyOptions({ width, height });
        setDimensions({ width, height });
      }
    });
    observer.observe(element);
    setDimensions({ width: element.clientWidth, height: element.clientHeight });
    return () => {
      observer.disconnect();
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(refreshOverlay);
      chart.timeScale().unsubscribeVisibleTimeRangeChange(refreshOverlay);
      chart.remove();
      if (chartRef.current === chart) chartRef.current = null;
      if (seriesRef.current === series) seriesRef.current = null;
    };
  }, [candles]);

  const highY = range && seriesRef.current ? seriesRef.current.priceToCoordinate(range.high) : null;
  const lowY = range && seriesRef.current ? seriesRef.current.priceToCoordinate(range.low) : null;
  const startX = range && chartRef.current ? chartRef.current.timeScale().timeToCoordinate(range.start) : null;
  const eventX = range?.breakoutTime && chartRef.current
    ? chartRef.current.timeScale().timeToCoordinate(range.breakoutTime) : null;
  const eventY = range?.breakoutPrice !== null && range?.breakoutPrice !== undefined && seriesRef.current
    ? seriesRef.current.priceToCoordinate(range.breakoutPrice) : null;
  const visibleRange = highY !== null && lowY !== null && startX !== null;

  return (
    <div className="market-chart-shell">
      {state === "loading" && <div className="chart-empty">{message}</div>}
      {state === "error" && <div className="chart-empty">{message}</div>}
      <div ref={host} className="market-chart" style={{ visibility: state === "ready" ? "visible" : "hidden" }} />
      {visibleRange && dimensions.width > 0 && (
        <svg className="chart-drawings" width={dimensions.width} height={dimensions.height} aria-hidden="true">
          <rect x={Math.max(0, startX!)} y={Math.min(highY!, lowY!)}
            width={Math.max(0, dimensions.width - Math.max(0, startX!) - 58)}
            height={Math.abs(lowY! - highY!)} fill="#2563eb" fillOpacity="0.07"
            stroke="#2563eb" strokeDasharray="5 4" />
          <line x1={Math.max(0, startX!)} x2={dimensions.width - 58} y1={highY!} y2={highY!}
            stroke="#d28b24" strokeWidth="1.5" />
          <line x1={Math.max(0, startX!)} x2={dimensions.width - 58} y1={lowY!} y2={lowY!}
            stroke="#2563eb" strokeWidth="1.5" />
          <text x={Math.max(5, startX! + 6)} y={Math.max(13, highY! - 7)} fill="#a66a12" fontSize="10">Résistance du range</text>
          <text x={Math.max(5, startX! + 6)} y={Math.min(dimensions.height - 8, lowY! + 14)} fill="#2563eb" fontSize="10">Support du range</text>
          {eventX !== null && eventY !== null && (
            <>
              <circle cx={eventX} cy={eventY} r="5" fill={range?.event === "Réintégration du range" ? "#d97706" : "#2563eb"} stroke="#fff" strokeWidth="2" />
              <text x={Math.min(dimensions.width - 150, Math.max(4, eventX + 8))}
                y={Math.max(14, eventY - 10)} fill="#1d4ed8" fontSize="10" fontWeight="700">{range?.event}</text>
            </>
          )}
        </svg>
      )}
      {state === "ready" && <div className="chart-connection live"><span /> Données Biquote · actualisation 60 s</div>}
      {range && state === "ready" && (
        <div className="chart-range-caption">
          <b>Structure Forex · range pédagogique</b>
          <span>Résistance : {range.high.toPrecision(6)}</span>
          <span>Support : {range.low.toPrecision(6)}</span>
          <strong>{range.event}</strong>
        </div>
      )}
    </div>
  );
}
