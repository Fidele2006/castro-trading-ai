import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
const intervals: Record<string, string> = { "5m": "5", "15m": "15", "1h": "60", "4h": "240" };

export async function GET(request: NextRequest) {
  const symbol = request.nextUrl.searchParams.get("symbol")?.toUpperCase() ?? "";
  const interval = request.nextUrl.searchParams.get("interval") ?? "15m";
  const bybitInterval = intervals[interval];
  if (!/^[A-Z0-9]{4,24}$/.test(symbol) || !bybitInterval) return NextResponse.json({ error: "Paramètres invalides" }, { status: 400 });

  try {
    const response = await fetch(`https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=200`, { cache: "no-store", signal: AbortSignal.timeout(9000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const rows = await response.json();
    return NextResponse.json({ source: "Binance", candles: rows.map((r: any[]) => ({ time: Number(r[0]), open: Number(r[1]), high: Number(r[2]), low: Number(r[3]), close: Number(r[4]), volume: Number(r[5]), closeTime: Number(r[6]) })) });
  } catch {}

  try {
    const response = await fetch(`https://api.bybit.com/v5/market/kline?category=spot&symbol=${encodeURIComponent(symbol)}&interval=${bybitInterval}&limit=200`, { cache: "no-store", signal: AbortSignal.timeout(9000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    if (payload.retCode !== 0 || !Array.isArray(payload.result?.list)) throw new Error("Réponse Bybit invalide");
    const duration: Record<string, number> = { "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000 };
    const candles = payload.result.list.map((r: string[]) => ({ time: Number(r[0]), open: Number(r[1]), high: Number(r[2]), low: Number(r[3]), close: Number(r[4]), volume: Number(r[5]), closeTime: Number(r[0]) + duration[interval] })).reverse();
    return NextResponse.json({ source: "Bybit", candles });
  } catch (e) {
    return NextResponse.json({ error: "Chandeliers indisponibles sur Binance et Bybit", details: e instanceof Error ? e.message : "erreur" }, { status: 503 });
  }
}
