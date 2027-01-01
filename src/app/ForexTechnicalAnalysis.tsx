"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, AlertCircle, RefreshCw } from "lucide-react";
import { analyzeForex, type ForexCandle } from "./forex-analysis-core";

export default function ForexTechnicalAnalysis({ symbol, interval }: { symbol: string; interval: string }) {
  const [candles, setCandles] = useState<ForexCandle[]>([]);
  const [updatedAt, setUpdatedAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        setError("");
        const response = await fetch(
          `/api/forex/ohlc?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}`,
          { cache: "no-store" },
        );
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Données Forex indisponibles.");
        if (active) {
          setCandles(payload.bars);
          setUpdatedAt(payload.updatedAt);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Erreur de lecture des données Forex.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const timer = window.setInterval(load, 60000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [symbol, interval]);

  const result = useMemo(() => candles.length ? analyzeForex(candles) : null, [candles]);

  return (
    <section className="panel technical-panel">
      <div className="panel-head">
        <div><span className="muted">MOTEUR FOREX · BIQUOTE</span><h3>Structure du marché · {symbol}</h3></div>
        <Activity size={20} className="blue"/>
      </div>
      {loading && !result && <p className="technical-state">Chargement des bougies Forex clôturées…</p>}
      {error && <p className="technical-error"><AlertCircle size={16}/>{error}</p>}
      {result && <>
        <div className="technical-summary">
          <span className="muted">TENDANCE / STRUCTURE</span>
          <b>{result.trend}</b>
          <p>Lecture indépendante sur {interval}. Aucune EMA, aucun MACD et aucun RSI dans le module Forex.</p>
        </div>
        <div className="pattern-validation">
          <div className="pattern-validation-head">
            <div><span className="muted">FIGURE CHARTISTE</span><b>{result.pattern}</b></div>
            <strong>{result.state}</strong>
          </div>
          <p className="pattern-direction">{result.detail}</p>
          <div className="technical-grid">
            <div className="technical-metric"><span>{result.rangeHigh !== null ? "Borne haute du range" : "Repère structurel haut"}</span><b>{result.structureHigh.toPrecision(7)}</b></div>
            <div className="technical-metric"><span>{result.rangeLow !== null ? "Borne basse du range" : "Repère structurel bas"}</span><b>{result.structureLow.toPrecision(7)}</b></div>
          </div>
        </div>
        <div className="technical-grid">
          <div className="technical-metric"><span>Dernière clôture</span><b>{result.lastPrice.toPrecision(7)}</b></div>
          <div className="technical-metric"><span>Support observé</span><b>{result.support.toPrecision(7)}</b><small>60 dernières bougies</small></div>
          <div className="technical-metric"><span>Résistance observée</span><b>{result.resistance.toPrecision(7)}</b><small>60 dernières bougies</small></div>
        </div>
        <div className="technical-foot">
          <span>{result.closedBars} bougies clôturées · {updatedAt ? new Date(updatedAt).toLocaleTimeString("fr-FR") : "—"}</span>
          <button onClick={() => window.location.reload()}><RefreshCw size={14}/> Actualiser</button>
        </div>
      </>}
      <p className="technical-disclaimer">Analyse pédagogique basée sur les bougies clôturées fournies par Biquote. Les cotations Forex/CFD sont indicatives et peuvent différer selon le fournisseur. La détection est heuristique et ne constitue pas une recommandation de transaction.</p>
    </section>
  );
}
