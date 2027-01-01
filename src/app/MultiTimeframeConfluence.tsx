"use client";

import { useEffect, useMemo, useState } from "react";
import { Layers3, RefreshCw } from "lucide-react";

type Row = { interval: string; label: string; role: string; trend: "Haussière" | "Baissière" | "Latérale"; breakout: "Cassure haussière" | "Cassure baissière" | "Aucune cassure récente" };
const frames = [
  { interval: "5m", label: "M5", role: "Scalping · très court terme" },
  { interval: "15m", label: "M15", role: "Scalping / intraday" },
  { interval: "1h", label: "H1", role: "Structure intraday" },
  { interval: "4h", label: "H4", role: "Tendance générale" },
];

function ema(values: number[], period: number) {
  const k = 2 / (period + 1);
  return values.reduce<number[]>((out, value, i) => {
    out.push(i === 0 ? value : value * k + out[i - 1] * (1 - k));
    return out;
  }, []);
}

function inspect(rows: number[][], frame: typeof frames[number]): Row {
  const candles = rows.filter(r => Number(r[6]) < Date.now());
  const closes = candles.map(r => Number(r[4]));
  const fast = ema(closes, 20).at(-1) ?? 0;
  const slow = ema(closes, 50).at(-1) ?? 0;
  const last = closes.at(-1) ?? 0;
  const trend = last > fast && fast > slow ? "Haussière" : last < fast && fast < slow ? "Baissière" : "Latérale";
  const prior = candles.slice(-21, -1);
  const high = Math.max(...prior.map(r => Number(r[2])));
  const low = Math.min(...prior.map(r => Number(r[3])));
  const breakout = last > high ? "Cassure haussière" : last < low ? "Cassure baissière" : "Aucune cassure récente";
  return { interval: frame.interval, label: frame.label, role: frame.role, trend, breakout };
}

export default function MultiTimeframeConfluence({ symbol }: { symbol: string }) {
  const [enabled, setEnabled] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!enabled || !symbol) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const results = await Promise.all(frames.map(async frame => {
          const response = await fetch(`/api/klines?symbol=${encodeURIComponent(symbol)}&interval=${frame.interval}`, { cache: "no-store" });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.error ?? "Données de confluence indisponibles");
          const rows = (payload.candles ?? []).map((r: { time: number; open: number; high: number; low: number; close: number; volume: number; closeTime: number }) => [r.time, r.open, r.high, r.low, r.close, r.volume, r.closeTime]);
          return inspect(rows, frame);
        }));
        if (active) setRows(results);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Erreur de chargement");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const timer = window.setInterval(load, 60000);
    return () => { active = false; window.clearInterval(timer); };
  }, [enabled, symbol, refreshKey]);

  const summary = useMemo(() => {
    const up = rows.filter(r => r.trend === "Haussière").length;
    const down = rows.filter(r => r.trend === "Baissière").length;
    const breaksUp = rows.filter(r => r.breakout === "Cassure haussière").length;
    const breaksDown = rows.filter(r => r.breakout === "Cassure baissière").length;
    if (rows.length !== 4) return "En attente des quatre analyses";
    if (up === 4 || down === 4) return "Tendances concordantes";
    if (up >= 3 || down >= 3) return "Confluence partielle";
    if (breaksUp > 0 && breaksDown > 0) return "Signaux de cassure divergents";
    return "Structures mixtes";
  }, [rows]);

  return <section className="panel confluence-panel">
    <div className="panel-head">
      <div><span className="muted">LECTURE COMPLÉMENTAIRE</span><h3><Layers3 size={17}/> Confluence multi-timeframe</h3></div>
      <button className={enabled ? "confluence-toggle active" : "confluence-toggle"} onClick={() => setEnabled(v => !v)}>{enabled ? "Désactiver" : "Activer"}</button>
    </div>
    <p className="confluence-intro">Compare séparément M5, M15, H1 et H4. Cette synthèse ne modifie jamais l’analyse du timeframe sélectionné.</p>
    {enabled && <>
      {loading && <p className="confluence-state">Lecture des quatre périodes…</p>}
      {error && <p className="confluence-state error">{error}</p>}
      {rows.length === 4 && <><div className="confluence-summary"><span className="muted">SYNTHÈSE DES STRUCTURES</span><b>{summary}</b><small>Lecture descriptive des tendances et des cassures récentes, sans signal d’action.</small></div>
        <div className="confluence-grid">{rows.map(row => <div className="confluence-item" key={row.interval}><div><b>{row.label}</b><small>{row.role}</small></div><span className={row.trend === "Haussière" ? "trend-up" : row.trend === "Baissière" ? "trend-down" : "trend-flat"}>{row.trend}</span><p>{row.breakout}</p></div>)}</div>
      </>}
      <button className="confluence-refresh" onClick={() => setRefreshKey(value => value + 1)} disabled={loading}><RefreshCw size={13}/> Actualiser les analyses</button>
    </>}
    <p className="technical-disclaimer">Les quatre périodes sont chargées indépendamment. La confluence est facultative, descriptive et pédagogique ; elle ne garantit pas la suite du marché.</p>
  </section>;
}
