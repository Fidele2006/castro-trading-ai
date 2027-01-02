import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

type ForexAlert = {
  secret?: string;
  source?: string;
  symbol?: string;
  timeframe?: string;
  event?: string;
  close?: number;
  rangeHigh?: number;
  rangeLow?: number;
  eventTime?: number;
};

const allowedTimeframes = new Set(["5", "15", "60", "240"]);
const allowedEvents = new Set(["RANGE_BREAKOUT_UP", "RANGE_BREAKOUT_DOWN"]);

export async function POST(request: NextRequest) {
  const expectedSecret = process.env.TRADINGVIEW_WEBHOOK_SECRET;
  if (!expectedSecret) {
    return NextResponse.json(
      { accepted: false, error: "Webhook non configuré : secret serveur absent." },
      { status: 503 },
    );
  }

  let payload: ForexAlert;
  try {
    payload = (await request.json()) as ForexAlert;
  } catch {
    return NextResponse.json({ accepted: false, error: "JSON invalide." }, { status: 400 });
  }

  if (!payload || payload.secret !== expectedSecret) {
    return NextResponse.json({ accepted: false, error: "Authentification refusée." }, { status: 401 });
  }

  const validNumbers = [payload.close, payload.rangeHigh, payload.rangeLow, payload.eventTime]
    .every((value) => typeof value === "number" && Number.isFinite(value));

  if (
    payload.source !== "TradingView" ||
    typeof payload.symbol !== "string" ||
    payload.symbol.length < 3 ||
    payload.symbol.length > 40 ||
    typeof payload.timeframe !== "string" ||
    !allowedTimeframes.has(payload.timeframe) ||
    typeof payload.event !== "string" ||
    !allowedEvents.has(payload.event) ||
    !validNumbers ||
    (payload.rangeLow as number) >= (payload.rangeHigh as number)
  ) {
    return NextResponse.json({ accepted: false, error: "Format d'alerte non reconnu." }, { status: 400 });
  }

  // Structured server log is intentionally used for this first connectivity prototype.
  // Durable storage and dashboard display are a separate next step.
  console.info("FOREX_TRADINGVIEW_ALERT", {
    symbol: payload.symbol,
    timeframe: payload.timeframe,
    event: payload.event,
    close: payload.close,
    rangeHigh: payload.rangeHigh,
    rangeLow: payload.rangeLow,
    eventTime: payload.eventTime,
  });

  return NextResponse.json({
    accepted: true,
    message: "Alerte TradingView reçue et validée.",
    stored: false,
  });
}
