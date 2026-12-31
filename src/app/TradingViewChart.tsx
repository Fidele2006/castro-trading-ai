"use client";
import { useMemo } from "react";

const intervalMap: Record<string, string> = { "5m": "5", "15m": "15", "1h": "60", "4h": "240" };

export default function TradingViewChart({ symbol, interval }: { symbol: string; interval: string }) {
  const src = useMemo(() => {
    const params = new URLSearchParams({
      symbol,
      interval: intervalMap[interval] ?? "15",
      hide_top_toolbar: "0",
      hide_side_toolbar: "0",
      allow_symbol_change: "1",
      saveimage: "0",
      toolbarbg: "f1f3f6",
      theme: "light",
      style: "1",
      timezone: "Etc/UTC",
      withdateranges: "1",
      hideideas: "1",
      locale: "fr",
      studies: "[]",
      details: "1",
      hotlist: "0",
      calendar: "0"
    });
    return `https://s.tradingview.com/widgetembed/?${params.toString()}`;
  }, [symbol, interval]);

  return <div className="tradingview-wrap">
    <iframe key={src} title={`Graphique TradingView ${symbol} ${interval}`} src={src} className="tradingview-iframe" loading="lazy" allowFullScreen />
  </div>;
}
