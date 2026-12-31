"use client";

import { useEffect, useRef, useState } from "react";

const SCRIPT_URL = "https://widgets.tradingview-widget.com/w/en/tv-advanced-chart.js";
const intervalMap: Record<string, string> = { "5m": "5", "15m": "15", "1h": "60", "4h": "240" };
let widgetScriptPromise: Promise<void> | null = null;

function loadTradingViewWidget(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("Navigateur indisponible."));
  if (customElements.get("tv-advanced-chart")) return Promise.resolve();
  if (widgetScriptPromise) return widgetScriptPromise;

  widgetScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.type = "module";
    script.src = SCRIPT_URL;
    script.onload = () => resolve();
    script.onerror = () => {
      widgetScriptPromise = null;
      reject(new Error("Le widget TradingView n’a pas pu être chargé."));
    };
    document.head.appendChild(script);
  });
  return widgetScriptPromise;
}

export default function MarketChart({ symbol, interval }: { symbol: string; interval: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let active = true;
    const mountWidget = async () => {
      setStatus("loading");
      try {
        await loadTradingViewWidget();
        if (!active || !host.current) return;
        const widget = document.createElement("tv-advanced-chart");
        widget.setAttribute("symbol", `BINANCE:${symbol}`);
        widget.setAttribute("interval", intervalMap[interval] ?? "15");
        widget.setAttribute("theme", "light");
        widget.setAttribute("timezone", "Etc/UTC");
        widget.style.display = "block";
        widget.style.width = "100%";
        widget.style.height = "100%";
        host.current.replaceChildren(widget);
        setStatus("ready");
      } catch (error) {
        console.error(error);
        if (active) setStatus("error");
      }
    };
    void mountWidget();
    return () => {
      active = false;
      host.current?.replaceChildren();
    };
  }, [symbol, interval]);

  return (
    <div className="tradingview-wrap">
      {status !== "ready" && (
        <div className="tradingview-placeholder" role="status">
          {status === "loading" ? "Chargement du graphique TradingView…" : "Le graphique n’a pas pu être chargé. Vérifie ta connexion puis actualise la page."}
        </div>
      )}
      <div ref={host} className="tradingview-widget-host" aria-label={`Graphique TradingView de ${symbol}, unité ${interval}`} />
    </div>
  );
}
