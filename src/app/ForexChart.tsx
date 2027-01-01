"use client";

import { useEffect, useRef, useState } from "react";
import {
  CandlestickSeries,
  createChart,
  type IChartApi,
  type UTCTimestamp,
} from "lightweight-charts";

type Candle = {
  time: UTCTimestamp;
  open: number;
  high: number;
  low: number;
  close: number;
};

export default function ForexChart({ symbol, interval }: { symbol: string; interval: string }) {
  const host = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [message, setMessage] = useState("Chargement des bougies Biquote…");

  useEffect(() => {
    let active = true;
    const load = async () => {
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
        }));
        if (!active) return;
        if (next.length < 35) throw new Error("Historique insuffisant pour afficher le graphique.");
        setCandles(next);
        setState("ready");
        setMessage("");
      } catch (error) {
        if (active) {
          setState("error");
          setMessage(error instanceof Error ? error.message : "Erreur de chargement Forex.");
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
    const observer = new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect;
      if (rect) chart.applyOptions({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      chart.remove();
      if (chartRef.current === chart) chartRef.current = null;
    };
  }, [candles]);

  return (
    <div className="market-chart-shell">
      {state === "loading" && <div className="chart-empty">{message}</div>}
      {state === "error" && <div className="chart-empty">{message}</div>}
      <div ref={host} className="market-chart" style={{ visibility: state === "ready" ? "visible" : "hidden" }} />
      {state === "ready" && <div className="chart-connection live"><span /> Données Biquote · actualisation 60 s</div>}
    </div>
  );
}
