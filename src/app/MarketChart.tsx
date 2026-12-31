"use client";

import { useEffect, useRef } from "react";
import { CandlestickSeries, ColorType, createChart, type IChartApi, type ISeriesApi, type Time } from "lightweight-charts";

type Candle = { time: Time; open: number; high: number; low: number; close: number };

export default function MarketChart({ symbol, interval }: { symbol: string; interval: string }) {
  const host = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);

  useEffect(() => {
    if (!host.current) return;
    const chart = createChart(host.current, {
      width: host.current.clientWidth,
      height: 330,
      layout: { background: { type: ColorType.Solid, color: "#fbfcfe" }, textColor: "#718096" },
      grid: { vertLines: { color: "#edf1f6" }, horzLines: { color: "#edf1f6" } },
      rightPriceScale: { borderColor: "#e7edf4" },
      timeScale: { borderColor: "#e7edf4", timeVisible: true },
      crosshair: { vertLine: { color: "#a8bce7" }, horzLine: { color: "#a8bce7" } },
    });
    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#16a37a", downColor: "#e36b70", borderUpColor: "#16a37a",
      borderDownColor: "#e36b70", wickUpColor: "#16a37a", wickDownColor: "#e36b70",
    });
    chartRef.current = chart;
    seriesRef.current = series;
    const observer = new ResizeObserver(() => chart.applyOptions({ width: host.current?.clientWidth ?? 600 }));
    observer.observe(host.current);
    return () => { observer.disconnect(); chart.remove(); chartRef.current = null; seriesRef.current = null; };
  }, []);

  useEffect(() => {
    let socket: WebSocket | null = null;
    let active = true;
    const load = async () => {
      try {
        const response = await fetch(`https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=150`);
        if (!response.ok) throw new Error("Données de marché indisponibles");
        const rows = await response.json();
        if (!active) return;
        const candles: Candle[] = rows.map((r: (string | number)[]) => ({
          time: Math.floor(Number(r[0]) / 1000) as Time,
          open: Number(r[1]), high: Number(r[2]), low: Number(r[3]), close: Number(r[4]),
        }));
        seriesRef.current?.setData(candles);
        chartRef.current?.timeScale().fitContent();
        socket = new WebSocket(`wss://stream.binance.com:9443/ws/${symbol.toLowerCase()}@kline_${interval}`);
        socket.onmessage = (event) => {
          const k = JSON.parse(event.data).k;
          seriesRef.current?.update({
            time: Math.floor(Number(k.t) / 1000) as Time,
            open: Number(k.o), high: Number(k.h), low: Number(k.l), close: Number(k.c),
          });
        };
      } catch (error) {
        console.error(error);
      }
    };
    load();
    return () => { active = false; socket?.close(); };
  }, [symbol, interval]);

  return <div ref={host} className="market-chart" aria-label={`Graphique en chandeliers ${symbol} ${interval}`} />;
}
