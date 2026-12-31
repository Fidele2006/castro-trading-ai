"use client";

import { useEffect, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type Time,
} from "lightweight-charts";

type Candle = {
  time: Time;
  open: number;
  high: number;
  low: number;
  close: number;
};

type BinanceKlineMessage = {
  k: {
    t: number;
    o: string;
    h: string;
    l: string;
    c: string;
  };
};

export default function MarketChart({
  symbol,
  interval,
}: {
  symbol: string;
  interval: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const [connection, setConnection] = useState<"loading" | "live" | "reconnecting" | "error">("loading");

  useEffect(() => {
    const element = host.current;
    if (!element) return;

    const chart = createChart(element, {
      width: element.clientWidth,
      height: 330,
      layout: {
        background: { type: ColorType.Solid, color: "#fbfcfe" },
        textColor: "#718096",
        fontFamily: "DM Sans, sans-serif",
      },
      grid: {
        vertLines: { color: "#edf1f6" },
        horzLines: { color: "#edf1f6" },
      },
      rightPriceScale: { borderColor: "#e7edf4" },
      timeScale: { borderColor: "#e7edf4", timeVisible: true, secondsVisible: false },
      crosshair: {
        vertLine: { color: "#a8bce7" },
        horzLine: { color: "#a8bce7" },
      },
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#16a37a",
      downColor: "#e36b70",
      borderUpColor: "#16a37a",
      borderDownColor: "#e36b70",
      wickUpColor: "#16a37a",
      wickDownColor: "#e36b70",
    });

    chartRef.current = chart;
    seriesRef.current = series;

    const observer = new ResizeObserver(() => {
      if (host.current) chart.applyOptions({ width: host.current.clientWidth });
    });
    observer.observe(element);

    return () => {
      observer.disconnect();
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, []);

  useEffect(() => {
    let active = true;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let reconnectAttempts = 0;
    const abortController = new AbortController();

    const connect = () => {
      if (!active) return;
      setConnection(reconnectAttempts === 0 ? "loading" : "reconnecting");
      socket = new WebSocket(
        `wss://stream.binance.com:9443/ws/${symbol.toLowerCase()}@kline_${interval}`,
      );

      socket.onopen = () => {
        reconnectAttempts = 0;
        if (active) setConnection("live");
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as BinanceKlineMessage;
          const k = message.k;
          seriesRef.current?.update({
            time: Math.floor(k.t / 1000) as Time,
            open: Number(k.o),
            high: Number(k.h),
            low: Number(k.l),
            close: Number(k.c),
          });
        } catch {
          // Ignore malformed stream messages and keep the chart running.
        }
      };

      socket.onerror = () => {
        if (active) setConnection("reconnecting");
        socket?.close();
      };

      socket.onclose = () => {
        if (!active) return;
        setConnection("reconnecting");
        reconnectAttempts += 1;
        const delay = Math.min(1000 * 2 ** Math.min(reconnectAttempts, 5), 30000);
        reconnectTimer = setTimeout(connect, delay);
      };
    };

    const loadHistory = async () => {
      try {
        setConnection("loading");
        const response = await fetch(
          `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&limit=150`,
          { signal: abortController.signal },
        );
        if (!response.ok) throw new Error("Impossible de charger l’historique Binance.");
        const rows = (await response.json()) as (string | number)[][];
        if (!active) return;

        const candles: Candle[] = rows.map((row) => ({
          time: Math.floor(Number(row[0]) / 1000) as Time,
          open: Number(row[1]),
          high: Number(row[2]),
          low: Number(row[3]),
          close: Number(row[4]),
        }));

        seriesRef.current?.setData(candles);
        chartRef.current?.timeScale().fitContent();
        connect();
      } catch (error) {
        if (!active || (error instanceof Error && error.name === "AbortError")) return;
        setConnection("error");
        console.error(error);
      }
    };

    void loadHistory();

    return () => {
      active = false;
      abortController.abort();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [symbol, interval]);

  const statusText = {
    loading: "Chargement des données…",
    live: "Flux connecté",
    reconnecting: "Reconnexion…",
    error: "Données temporairement indisponibles",
  }[connection];

  return (
    <div className="chart-wrap">
      <div ref={host} className="market-chart" aria-label={`Graphique en chandeliers ${symbol} ${interval}`} />
      <div className={`chart-connection ${connection}`} role="status">
        <span />
        {statusText}
      </div>
    </div>
  );
}
