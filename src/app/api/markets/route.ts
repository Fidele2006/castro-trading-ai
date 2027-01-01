import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const revalidate = 20;

type Market = { symbol: string; baseAsset: string; price: number; volume: number; change24h: number };
const MIN_PRICE = 0.01;
const MAX_PRICE = 0.1;

function filterMarkets(items: Market[]) {
  return items.filter(m => Number.isFinite(m.price) && m.price >= MIN_PRICE && m.price <= MAX_PRICE)
    .sort((a, b) => a.baseAsset.localeCompare(b.baseAsset));
}

async function json(url: string) {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export async function GET() {
  const errors: string[] = [];
  try {
    const [info, tickers] = await Promise.all([
      json("https://api.binance.com/api/v3/exchangeInfo"),
      json("https://api.binance.com/api/v3/ticker/24hr")
    ]);
    const tickerMap = new Map(tickers.map((t: any) => [t.symbol, t]));
    const markets = filterMarkets(info.symbols.filter((s: any) => s.status === "TRADING" && s.quoteAsset === "USDT" && s.isSpotTradingAllowed !== false)
      .flatMap((s: any) => {
        const t: any = tickerMap.get(s.symbol);
        return t ? [{ symbol: s.symbol, baseAsset: s.baseAsset, price: Number(t.lastPrice), volume: Number(t.quoteVolume), change24h: Number(t.priceChangePercent) }] : [];
      }));
    return NextResponse.json({ source: "Binance", markets });
  } catch (e) { errors.push(`Binance: ${e instanceof Error ? e.message : "erreur"}`); }

  try {
    const [instruments, tickers] = await Promise.all([
      json("https://api.bybit.com/v5/market/instruments-info?category=spot&limit=1000"),
      json("https://api.bybit.com/v5/market/tickers?category=spot")
    ]);
    if (instruments.retCode !== 0 || tickers.retCode !== 0) throw new Error("Réponse Bybit invalide");
    const tickerMap = new Map(tickers.result.list.map((t: any) => [t.symbol, t]));
    const markets = filterMarkets(instruments.result.list.filter((s: any) => s.status === "Trading" && s.quoteCoin === "USDT")
      .flatMap((s: any) => {
        const t: any = tickerMap.get(s.symbol);
        return t ? [{ symbol: s.symbol, baseAsset: s.baseCoin, price: Number(t.lastPrice), volume: Number(t.turnover24h), change24h: Number(t.price24hPcnt) * 100 }] : [];
      }));
    return NextResponse.json({ source: "Bybit", markets });
  } catch (e) { errors.push(`Bybit: ${e instanceof Error ? e.message : "erreur"}`); }

  try {
    const data = await json("https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=volume_desc&per_page=250&page=1&sparkline=false");
    const markets = filterMarkets(data.flatMap((c: any) => {
      if (!c.symbol || !c.current_price) return [];
      const baseAsset = String(c.symbol).toUpperCase();
      return [{ symbol: `${baseAsset}USDT`, baseAsset, price: Number(c.current_price), volume: Number(c.total_volume ?? 0), change24h: Number(c.price_change_percentage_24h ?? 0) }];
    }));
    return NextResponse.json({ source: "CoinGecko", markets, note: "Prix et catalogue uniquement; les chandeliers M5/M15/H1/H4 nécessitent une source OHLC compatible." });
  } catch (e) { errors.push(`CoinGecko: ${e instanceof Error ? e.message : "erreur"}`); }

  return NextResponse.json({ error: "Fournisseurs de marché indisponibles", details: errors }, { status: 503 });
}
