"use client";

import { useState } from "react";
import { Activity, BookOpen, CandlestickChart, ChevronDown, CircleHelp, Compass, Layers3, Menu, Search, ShieldCheck, TrendingUp } from "lucide-react";

const assets = ["XRP/USDT", "1000PEPE/USDT", "ZIL/USDT"];
const periods = ["M5", "M15", "H1", "H4"];

export default function Home() {
  const [asset, setAsset] = useState(assets[0]);
  const [period, setPeriod] = useState("M15");
  const [section, setSection] = useState("Vue générale");
  const [menu, setMenu] = useState(false);

  return <main className="shell">
    <aside className={menu ? "sidebar open" : "sidebar"}>
      <div className="brand"><div className="brand-mark"><CandlestickChart size={22}/></div><div><b>CASTRO</b><span>TRADING AI</span></div></div>
      <div className="nav-label">ESPACE DE TRAVAIL</div>
      {[[Compass,"Vue générale"],[Activity,"Analyse technique"],[BookOpen,"Académie"],[Layers3,"Méthodes"]].map(([Icon,label]: any) =>
        <button key={label} className={section===label ? "nav active" : "nav"} onClick={()=>{setSection(label);setMenu(false)}}><Icon size={18}/>{label}</button>)}
      <div className="side-note"><ShieldCheck size={18}/><b>Mode éducatif</b><p>Apprendre à lire le marché sans exécuter de transactions.</p></div>
      <div className="profile"><div className="avatar">C</div><div><b>CASTRO TRADING AI</b><span>Version pédagogique</span></div></div>
    </aside>
    <section className="content">
      <header className="topbar"><button className="icon-btn mobile" onClick={()=>setMenu(!menu)}><Menu/></button><div className="crumb">Espace de travail <span>/</span> {section}</div><div className="top-right"><span className="status"><i/> Prototype éducatif</span><button className="icon-btn"><CircleHelp size={19}/></button></div></header>
      <div className="page">
        <div className="welcome"><div><div className="eyebrow">TABLEAU DE BORD • FRANÇAIS</div><h1>Bienvenue sur CASTRO.</h1><p>Un espace clair pour apprendre l'analyse technique des marchés crypto.</p></div><div className="welcome-icon"><TrendingUp size={30}/></div></div>
        <div className="section-head"><div><h2>Vue du marché</h2><p>Sélectionne un actif et une unité de temps pour explorer les notions.</p></div><button className="outline"><Search size={16}/> Explorer</button></div>
        <div className="controls"><div className="asset-select"><label>ACTIF ÉTUDIÉ</label><div className="asset-options">{assets.map(a=><button key={a} onClick={()=>setAsset(a)} className={asset===a?"chip selected":"chip"}>{a}</button>)}</div></div><div className="period-select"><label>UNITÉ DE TEMPS</label><div className="period-options">{periods.map(p=><button key={p} onClick={()=>setPeriod(p)} className={period===p?"period chosen":"period"}>{p}</button>)}</div></div></div>
        <div className="grid">
          <div className="panel chart-panel"><div className="panel-head"><div><span className="muted">GRAPHIQUE PÉDAGOGIQUE</span><h3>{asset} <span className="tag">{period}</span></h3></div><button className="icon-btn"><ChevronDown size={18}/></button></div>
            <div className="chart-placeholder"><div className="chart-label">APERÇU VISUEL • DONNÉES FICTIVES</div><svg viewBox="0 0 700 250" role="img" aria-label="Illustration de bougies fictives"><defs><pattern id="grid" width="70" height="42" patternUnits="userSpaceOnUse"><path d="M 70 0 L 0 0 0 42" fill="none" stroke="#e9eef5" strokeWidth="1"/></pattern></defs><rect width="700" height="250" fill="url(#grid)"/><path d="M0 170 L70 160 L140 178 L210 130 L280 143 L350 95 L420 112 L490 70 L560 90 L630 45 L700 58" fill="none" stroke="#2563eb" strokeWidth="2.5" strokeDasharray="5 5"/>{Array.from({length:19},(_,i)=>{const x=25+i*36;const up=[1,3,4,7,9,11,14,16,18].includes(i);const y=up?145-i*5:105+i*2;return <g key={i} stroke={up?"#16a37a":"#e36b70"}><line x1={x+8} x2={x+8} y1={y-25} y2={y+30} strokeWidth="1.5"/><rect x={x} y={y-12} width="16" height="27" fill={up?"#d9f5eb":"#fde5e6"} strokeWidth="1.5" rx="1"/></g>})}</svg><div className="chart-foot"><span>Illustration non cotée</span><span>Pas de prix en temps réel</span></div></div>
            <div className="chart-legend"><span><i className="blue-dot"/> Structure du prix</span><span><i className="green-dot"/> Bougie haussière</span><span><i className="red-dot"/> Bougie baissière</span></div>
          </div>
          <div className="panel analysis"><div className="panel-head"><div><span className="muted">GUIDE D'OBSERVATION</span><h3>Points à étudier</h3></div><Activity size={20} className="blue"/></div><div className="lesson"><b>01 · Tendance</b><p>Repérer une succession de sommets et creux ascendants ou descendants.</p></div><div className="lesson"><b>02 · Range</b><p>Identifier une zone de consolidation entre un support et une résistance.</p></div><div className="lesson"><b>03 · Cassure</b><p>Étudier la clôture de la bougie au-delà de la zone et rechercher une confirmation.</p></div><div className="lesson"><b>04 · Contexte</b><p>Comparer les unités de temps et observer le volume lorsqu'il est disponible.</p></div></div>
        </div>
        <div className="section-head lower"><div><h2>Bibliothèque d'indicateurs</h2><p>Des outils pour comprendre, pas pour prédire avec certitude.</p></div></div>
        <div className="indicator-grid">{[["EMA 20 / 50 / 200","Observer la direction et la dynamique de tendance."],["RSI","Étudier la vitesse des mouvements du prix."],["MACD","Comparer les dynamiques et changements de momentum."],["ATR","Comprendre l'amplitude habituelle des variations."]].map(([name,desc])=><div className="indicator" key={name}><div className="indicator-icon"><Activity size={18}/></div><b>{name}</b><p>{desc}</p></div>)}</div>
        <div className="disclaimer"><ShieldCheck size={19}/><p><b>Information importante</b><br/>Ce site est un prototype éducatif avec illustration fictive. Il ne fournit ni cours en direct, ni recommandation d'achat ou de vente, ni exécution d'ordres. Les cassures peuvent être invalidées.</p></div>
        <footer>© 2026 CASTRO TRADING AI <span>Apprendre • Observer • Comprendre</span></footer>
      </div>
    </section>
  </main>;
}
