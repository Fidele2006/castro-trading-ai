import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const intervals = new Set(["5m", "15m", "1h", "4h"]);
const symbolPattern = /^[A-Z0-9]{3,15}$/;

export async function GET(request: NextRequest) {
  const symbol = (request.nextUrl.searchParams.get("symbol") ?? "").toUpperCase();
  const interval = request.nextUrl.searchParams.get("interval") ?? "15m";

  if (!symbolPattern.test(symbol) || !intervals.has(interval)) {
    return NextResponse.json({ error: "Paramètres symbol/interval invalides." }, { status: 400 });
  }

  try {
    const url = new URL(`https://biquote.io/api/${encodeURIComponent(symbol)}/ohlc`);
    url.searchParams.set("interval", interval);
    url.searchParams.set("limit", "180");

    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
      headers: { Accept: "application/json" },
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: "Le fournisseur Forex ne répond pas correctement.", providerStatus: response.status },
        { status: 502 },
      );
    }

    const payload = await response.json();
    if (!Array.isArray(payload?.bars)) {
      return NextResponse.json({ error: "Format OHLC inattendu du fournisseur." }, { status: 502 });
    }

    const bars = payload.bars
      .filter((bar: any) => bar && bar.isOpen !== true)
      .map((bar: any) => ({
        time: Math.floor(new Date(bar.openTime).getTime() / 1000),
        open: Number(bar.open),
        high: Number(bar.high),
        low: Number(bar.low),
        close: Number(bar.close),
        volume: Number(bar.tickVolume ?? bar.volume ?? 0),
      }))
      .filter((bar: any) =>
        Number.isFinite(bar.time) &&
        [bar.open, bar.high, bar.low, bar.close].every(Number.isFinite) &&
        bar.high >= bar.low &&
        bar.high >= Math.max(bar.open, bar.close) &&
        bar.low <= Math.min(bar.open, bar.close)
      )
      .sort((a: { time: number }, b: { time: number }) => a.time - b.time);

    if (bars.length < 35) {
      return NextResponse.json(
        { error: "Historique Forex insuffisant pour cette paire et cette unité de temps.", barsAvailable: bars.length },
        { status: 503 },
      );
    }

    return NextResponse.json({
      symbol,
      interval,
      provider: "Biquote",
      updatedAt: new Date().toISOString(),
      bars,
    }, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    const message = error instanceof Error && error.name === "TimeoutError"
      ? "Délai dépassé lors de la récupération des données Forex."
      : "Impossible de récupérer les données Forex pour le moment.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
