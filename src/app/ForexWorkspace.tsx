"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, CandlestickChart, Clock3, Info, Layers3, Search, ShieldCheck } from "lucide-react";
import TradingViewChart from "./TradingViewChart";

const pairs = [
  "FX:EURUSD","FX:GBPUSD","FX:USDJPY","FX:USDCHF","FX:USDCAD","FX:AUDUSD","FX:NZDUSD",
  "FX:EURGBP","FX:EURJPY","FX:GBPJPY","FX:EURCHF","FX:EURCAD","FX:EURAUD","FX:EURNZD",
  "FX:GBPCAD","FX:GBPCHF","FX:GBPAUD","FX:GBPNZD","FX:AUDJPY","FX:AUDCAD","FX:AUDCHF",
  "FX:AUDNZD","FX:CADJPY","FX:CADCHF","FX:CHFJPY","FX:NZDJPY","FX:NZDCAD","FX:NZDCHF",
  "FX:USDSGD","FX:USDZAR","FX:USDMXN","FX:USDTRY","FX:USDNOK","FX:USDSEK","FX:USDDKK",
  "FX:USDPLN","FX:USDHKD","FX:USDCNH"
];
const timeframes = [{ label: "M5", value: "5m" }, { label: "M15", value: "15m" }, { label: "H1", value: "1h" }, { label: "H4", value: "4h" }];
const patterns = [
  { name: "Double sommet / double creux", detail: "Recherche de deux sommets ou creux proches, avec une zone intermédiaire identifiable.", group: "Retournement" },
  { name: "Épaules-tête-épaules", detail: "Structure à trois sommets, dont un sommet central plus marqué ; version inversée également prévue.", group: "Retournement" },
  { name: "Triangles", detail: "Convergence des sommets et des creux : triangle ascendant, descendant ou symétrique.", group: "Consolidation" },
  { name: "Drapeaux et fanions", detail: "Pause structurée après un mouvement directionnel, à distinguer d'une simple volatilité.", group: "Continuation" },
  { name: "Biseaux", detail: "Convergence de deux lignes de tendance inclinées, ascendantes ou descendantes.", group: "Retournement / continuation" },
  { name: "Range et cassure", detail: "Consolidation entre bornes horizontales ; une cassure devra être confirmée à la clôture.", group: "Cassure" }
];

export default function ForexWorkspace({ onBack }: { onBack: () => void }) {
  const [symbol, setSymbol] = useState("FX:EURUSD");
  const [interval, setInterval] = useState("15m");
  const [query, setQuery] = useState("");
  const pairLabel = symbol.replace("FX:", "");
  const filteredPairs = useMemo(() => pairs.filter((pair) => pair.toLowerCase().includes(query.toLowerCase())), [query]);

  return <div className="forex-workspace">
    <div className="forex-heading">
      <div>
        <div className="eyebrow">ESPACE DE MARCHÉ • ANALYSE CHARTISTE</div>
        <h1>Marché Forex</h1>
        <p>Étude des structures de prix et des figures chartistes, sans indicateurs techniques.</p>
      </div>
      <button className="back-dashboard" onClick={onBack}><ArrowLeft size={16}/> Retour aux marchés</button>
    </div>

    <div className="forex-toolbar panel">
      <div className="forex-pair-picker">
        <label>PAIRE DE DEVISES</label>
        <div className="search-box"><Search size={16}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher une paire…"/></div>
        <div className="forex-pair-list">
          {filteredPairs.map((pair) => <button key={pair} className={symbol === pair ? "chip selected" : "chip"} onClick={() => setSymbol(pair)}>{pair.replace("FX:", "")}</button>)}
        </div>
        <small className="list-note">{filteredPairs.length} paires dans le catalogue. Aucun filtre de prix Forex.</small>
      </div>
      <div className="forex-timeframes">
        <label>UNITÉ DE TEMPS</label>
        <div className="period-options">{timeframes.map((timeframe) => <button key={timeframe.value} className={interval === timeframe.value ? "period chosen" : "period"} onClick={() => setInterval(timeframe.value)}>{timeframe.label}</button>)}</div>
        <small className="range-note"><Clock3 size={12}/> Analyse indépendante pour chaque timeframe.</small>
      </div>
    </div>

    <div className="panel forex-chart-panel">
      <div className="panel-head">
        <div><span className="muted">GRAPHIQUE TRADINGVIEW · SANS INDICATEURS</span><h3>{pairLabel} <span className="tag">{timeframes.find((item) => item.value === interval)?.label}</span></h3></div>
        <span className="live-pill">GRAPHIQUE</span>
      </div>
      <TradingViewChart symbol={symbol} interval={interval}/>
      <p className="attribution">Graphique fourni par TradingView. Les figures et leurs confirmations seront analysées séparément.</p>
    </div>

    <section className="forex-pattern-section">
      <div className="section-head"><div><h2>Moteur d'analyse chartiste</h2><p>Figures prévues pour l'analyse Forex.</p></div><span className="market-count forex-status">Moteur à connecter</span></div>
      <div className="forex-pattern-grid">
        {patterns.map((pattern) => <article className="forex-pattern-card" key={pattern.name}>
          <div className="forex-pattern-icon"><Layers3 size={17}/></div>
          <div className="forex-pattern-copy"><span>{pattern.group}</span><b>{pattern.name}</b><p>{pattern.detail}</p></div>
          <span className="pattern-pending">En préparation</span>
        </article>)}
      </div>
      <div className="forex-notice"><Info size={18}/><p><b>Détection automatique non activée pour le moment.</b><br/>Le graphique TradingView est opérationnel. Les figures ne seront déclarées détectées qu'après connexion et validation du moteur Pine Script ; aucune analyse fictive ne sera affichée.</p></div>
    </section>

    <div className="disclaimer"><ShieldCheck size={19}/><p><b>Mode éducatif</b><br/>Les figures chartistes sont des configurations visuelles qui peuvent échouer ou être invalidées. Cette interface sert à apprendre à les reconnaître et ne fournit pas de recommandations de transaction.</p></div>
  </div>;
}
