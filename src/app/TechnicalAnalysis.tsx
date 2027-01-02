"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, AlertCircle, RefreshCw } from "lucide-react";

import { calculate, fmt, type Candle, type Snapshot } from "./technical-analysis-core";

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
        const response = await fetch(`https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&limit=600`);
        if (!response.ok) throw new Error("Données de chandeliers indisponibles");
        const rows = await response.json();
        const candles: Candle[] = rows.filter((row: (string | number)[]) => Number(row[6]) < Date.now()).map((row: (string | number)[]) => ({ time: Number(row[0]), open: Number(row[1]), high: Number(row[2]), low: Number(row[3]), close: Number(row[4]), volume: Number(row[5]) }));
        const requiredHistory = interval === "1h" || interval === "4h" ? 405 : 205;
        if (active && candles.length >= requiredHistory) setSnapshot({ candles, updatedAt: new Date() });
        else if (active) throw new Error(`Historique insuffisant : ${requiredHistory} bougies clôturées sont nécessaires pour stabiliser les EMA de ce timeframe.`);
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

  const result = useMemo(() => snapshot ? calculate(snapshot.candles, interval) : null, [snapshot, interval]);
  return (
    <section className="panel technical-panel">
      <div className="panel-head"><div><span className="muted">MOTEUR PÉDAGOGIQUE</span><h3>Analyse technique · {symbol}</h3></div><Activity size={20} className="blue"/></div>
      {loading && !result && <p className="technical-state">Calcul des indicateurs en cours…</p>}
      {error && <p className="technical-error"><AlertCircle size={16}/>{error}. Réessaie dans un instant.</p>}
      {result && <>
        <div className="technical-summary"><span className="muted">LECTURE DES CINQ EMA</span><b>{result.emaStructure}</b><p>{result.range}. Les cinq moyennes sont calculées séparément sur l’unité de temps sélectionnée.</p></div>
        <div className="technical-summary">
          <span className="muted">STRUCTURE DE TENDANCE · 100 DERNIÈRES BOUGIES</span>
          <b>{result.trend.direction === "neutre" ? "Tendance neutre" : "Tendance " + result.trend.direction}</b>
          <p>{result.trend.structure}. Confiance descriptive : {result.trend.confidence}. Cette lecture repose sur les pivots confirmés, pas sur une prédiction.</p>
          <div className="trend-structure-grid">
            <span>Sommets ascendants <strong>{result.trend.higherHighs}</strong></span>
            <span>Creux ascendants <strong>{result.trend.higherLows}</strong></span>
            <span>Sommets descendants <strong>{result.trend.lowerHighs}</strong></span>
            <span>Creux descendants <strong>{result.trend.lowerLows}</strong></span>
          </div>
        </div>
        <div className={`pattern-validation pattern-${result.status.toLowerCase().replace(" ", "-")}`}>
          <div className="pattern-validation-head">
            <div><span className="muted">DÉTECTION DE FIGURE</span><b>{result.detected ? result.name : "Aucune figure / cassure confirmée"}</b></div>
            <strong>{result.status}</strong>
          </div>
          {result.detected ? <>
            <p className="pattern-direction">Cassure {result.direction} détectée sur la période récente. Niveau de cassure : {result.breakoutLevel === null ? "—" : fmt(result.breakoutLevel)}.</p>
            <div className="technical-summary"><span className="muted">SUIVI COMMUN CASSURE / PULLBACK</span><b>{result.retestState}</b><p>{result.retestState === "NON OBSERVÉ" ? "Aucune cassure récente de la limite identifiée." : result.retestState === "EN ATTENTE" ? "Cassure repérée : aucun retour sur le niveau n'est encore observé." : result.retestState === "EN COURS" ? "Le prix teste le niveau de cassure : le pullback reste en cours." : result.retestState === "RÉINTÉGRATION" ? "Le prix a clôturé à l’intérieur de l’ancien range. La réintégration est signalée séparément et ne devient invalidante que si la borne opposée du range est franchie." : result.retestState === "CONFIRMÉ" ? "Le prix a retesté le niveau puis clôturé à nouveau dans le sens de la cassure." : "La clôture a franchi la borne structurelle propre à cette configuration : elle est invalidée."}</p></div>
            <div className="confirmation-list">
              {result.confirmations.map(item => <div className="confirmation-row" key={item.label}>
                <span className={item.ok ? "confirmation-dot is-ok" : "confirmation-dot is-fail"} />
                <div><b>{item.label}</b><small>{item.detail}</small></div>
                <strong>{item.ok ? "Cohérent" : "Contradiction"}</strong>
              </div>)}
            </div>
            <p className="pattern-rule">Chaque timeframe est analysé indépendamment. Les EMA, le MACD et le RSI apportent des confirmations ou contradictions informatives, sans jamais invalider la figure. Seule une clôture au-delà de la borne structurelle d’invalidation invalide la configuration.</p>
          </> : <p className="pattern-direction">Le moteur attend une figure confirmée et, pour les doubles sommets / creux, une cassure de la ligne de cou.</p>}
        </div>
        <div className="technical-grid">
          <div className="technical-metric"><span>Dernier cours</span><b>{fmt(result.price)}</b></div>
          <div className="technical-metric"><span>RSI (14)</span><b>{result.rsiValue?.toFixed(2) ?? "—"}</b><small>Momentum</small></div>
          {result.emaValues.map(item=><div className="technical-metric" key={item.period}><span>EMA {item.period}</span><b>{fmt(item.value)}</b><small>Paramètre du timeframe {interval}</small></div>)}
          <div className="technical-metric"><span>MACD</span><b>{fmt(result.macd)}</b><small>Signal : {fmt(result.macdSignal)}</small></div>
          <div className="technical-metric"><span>Support observé</span><b>{fmt(result.support)}</b><small>60 dernières bougies</small></div>
          <div className="technical-metric"><span>Résistance observée</span><b>{fmt(result.resistance)}</b><small>60 dernières bougies</small></div>
        </div>
        <div className="technical-foot"><span>Données publiques Binance · {snapshot?.updatedAt.toLocaleTimeString("fr-FR")}</span><button onClick={() => window.location.reload()} aria-label="Actualiser la page"><RefreshCw size={14}/> Actualiser</button></div>
      </>}
      <p className="technical-disclaimer">Indicateurs calculés à partir des 600 dernières bougies, avec un historique adapté aux EMA les plus longues du timeframe. Les supports et résistances affichés sont des extrêmes de période, pas des niveaux garantis. Ces informations sont uniquement pédagogiques.</p>
    </section>
  );
}
