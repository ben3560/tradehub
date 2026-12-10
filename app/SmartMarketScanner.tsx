
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  createMarketFeed,
  type MarketFeedStatus,
} from "./marketFeed";
import type { MarketCandle } from "./strategyEngine";

const MARKETS = [
  { label: "Volatility 75 Index", symbol: "R_75", category: "Volatility" },
  { label: "Volatility 100 Index", symbol: "R_100", category: "Volatility" },
  { label: "Boom 500 Index", symbol: "BOOM500", category: "Boom" },
  { label: "Crash 500 Index", symbol: "CRASH500", category: "Crash" },
];

type FilterType = "ALL" | "BULLISH" | "BEARISH" | "NEUTRAL";

type MarketState = {
  candles: MarketCandle[];
  status: MarketFeedStatus;
  error: string;
};

type Analysis = {
  symbol: string;
  label: string;
  category: string;
  price: number | null;
  rsi: number | null;
  sma20: number | null;
  sma50: number | null;
  macd: number | null;
  atr: number | null;
  volatilityPercent: number | null;
  direction: "BULLISH" | "BEARISH" | "NEUTRAL";
  strength: number;
  reason: string;
  candleCount: number;
  status: MarketFeedStatus;
  error: string;
};

const EMPTY_MARKET_STATE: MarketState = {
  candles: [],
  status: "Connecting",
  error: "",
};

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function calculateSMA(prices: number[], period: number): number | null {
  if (prices.length < period) return null;
  return average(prices.slice(-period));
}

function calculateEMA(values: number[], period: number): number[] {
  if (values.length === 0) return [];

  const multiplier = 2 / (period + 1);
  const result = [values[0]];

  for (let i = 1; i < values.length; i++) {
    result.push(
      values[i] * multiplier +
        result[i - 1] * (1 - multiplier)
    );
  }

  return result;
}

function calculateRSI(prices: number[], period = 14): number | null {
  if (prices.length <= period) return null;

  let gains = 0;
  let losses = 0;

  for (let i = prices.length - period; i < prices.length; i++) {
    const change = prices[i] - prices[i - 1];

    if (change > 0) gains += change;
    else losses += Math.abs(change);
  }

  const averageGain = gains / period;
  const averageLoss = losses / period;

  if (averageLoss === 0) return 100;
  if (averageGain === 0) return 0;

  const relativeStrength = averageGain / averageLoss;
  return 100 - 100 / (1 + relativeStrength);
}

function calculateMACD(prices: number[]): number | null {
  if (prices.length < 35) return null;

  const fastEMA = calculateEMA(prices, 12);
  const slowEMA = calculateEMA(prices, 26);

  const macdLine = prices.map(
    (_, index) => fastEMA[index] - slowEMA[index]
  );

  const signalLine = calculateEMA(macdLine, 9);
  const last = prices.length - 1;

  return macdLine[last] - signalLine[last];
}

function calculateATR(candles: MarketCandle[], period = 14): number | null {
  if (candles.length <= period) return null;

  const trueRanges: number[] = [];

  for (let i = 1; i < candles.length; i++) {
    const current = candles[i];
    const previous = candles[i - 1];

    trueRanges.push(
      Math.max(
        current.high - current.low,
        Math.abs(current.high - previous.close),
        Math.abs(current.low - previous.close)
      )
    );
  }

  return average(trueRanges.slice(-period));
}

function analyseMarket(
  market: (typeof MARKETS)[number],
  state: MarketState
): Analysis {
  const candles = [...state.candles].sort(
    (a, b) => (a.epoch ?? 0) - (b.epoch ?? 0)
  );

  const prices = candles.map((candle) => candle.close);
  const price = prices.length ? prices[prices.length - 1] : null;

  const sma20 = calculateSMA(prices, 20);
  const sma50 = calculateSMA(prices, 50);
  const rsi = calculateRSI(prices);
  const macd = calculateMACD(prices);
  const atr = calculateATR(candles);

  const volatilityPercent =
    atr !== null && price !== null && price > 0
      ? (atr / price) * 100
      : null;

  let bullishScore = 0;
  let bearishScore = 0;

  const previousPrice =
    prices.length >= 2 ? prices[prices.length - 2] : null;

  if (
    price !== null &&
    sma20 !== null &&
    sma50 !== null &&
    rsi !== null &&
    macd !== null &&
    previousPrice !== null
  ) {
    if (price > sma20) bullishScore += 20;
    if (price < sma20) bearishScore += 20;

    if (sma20 > sma50) bullishScore += 25;
    if (sma20 < sma50) bearishScore += 25;

    if (macd > 0) bullishScore += 20;
    if (macd < 0) bearishScore += 20;

    if (rsi >= 50 && rsi < 70) bullishScore += 20;
    if (rsi <= 50 && rsi > 30) bearishScore += 20;

    if (price > previousPrice) bullishScore += 15;
    if (price < previousPrice) bearishScore += 15;
  }

  let direction: Analysis["direction"] = "NEUTRAL";
  let strength = Math.max(bullishScore, bearishScore);
  let reason = "No strong directional agreement between indicators.";

  if (
    bullishScore >= 60 &&
    bullishScore > bearishScore + 10
  ) {
    direction = "BULLISH";
    strength = bullishScore;
    reason = "Bullish alignment across price, moving averages and momentum.";
  } else if (
    bearishScore >= 60 &&
    bearishScore > bullishScore + 10
  ) {
    direction = "BEARISH";
    strength = bearishScore;
    reason = "Bearish alignment across price, moving averages and momentum.";
  } else if (prices.length < 50) {
    reason = "Waiting for at least 50 closed candles.";
  } else if (
    rsi !== null &&
    (rsi >= 70 || rsi <= 30)
  ) {
    reason = "RSI is in an extended zone; directional confirmation is limited.";
  }

  return {
    symbol: market.symbol,
    label: market.label,
    category: market.category,
    price,
    rsi,
    sma20,
    sma50,
    macd,
    atr,
    volatilityPercent,
    direction,
    strength,
    reason,
    candleCount: candles.length,
    status: state.status,
    error: state.error,
  };
}

function formatPrice(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "--";

  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

function formatNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "--";
  return value.toFixed(2);
}

function DirectionBadge({
  direction,
}: {
  direction: Analysis["direction"];
}) {
  const styles = {
    BULLISH: "border-[#00D68F]/30 bg-[#00D68F]/10 text-[#00D68F]",
    BEARISH: "border-red-400/30 bg-red-400/10 text-red-400",
    NEUTRAL: "border-slate-500/30 bg-slate-500/10 text-slate-300",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-[10px] font-bold tracking-wider ${styles[direction]}`}
    >
      {direction}
    </span>
  );
}

export default function SmartMarketScanner({
  onSelectMarket,
}: {
  onSelectMarket: (symbol: string) => void;
}) {
  const [marketStates, setMarketStates] = useState<
    Record<string, MarketState>
  >(() =>
    Object.fromEntries(
      MARKETS.map((market) => [market.symbol, EMPTY_MARKET_STATE])
    )
  );

  const [filter, setFilter] = useState<FilterType>("ALL");

  useEffect(() => {
    const feeds = MARKETS.map((market) =>
      createMarketFeed(market.symbol, 60, {
        onCandles: (candles) => {
          setMarketStates((previous) => ({
            ...previous,
            [market.symbol]: {
              ...previous[market.symbol],
              candles,
              error: "",
            },
          }));
        },

        onStatus: (status) => {
          setMarketStates((previous) => ({
            ...previous,
            [market.symbol]: {
              ...previous[market.symbol],
              status,
            },
          }));
        },

        onError: (message) => {
          setMarketStates((previous) => ({
            ...previous,
            [market.symbol]: {
              ...previous[market.symbol],
              error: message,
            },
          }));
        },
      })
    );

    return () => {
      feeds.forEach((feed) => feed.disconnect());
    };
  }, []);

  const analyses = useMemo(
    () =>
      MARKETS.map((market) =>
        analyseMarket(
          market,
          marketStates[market.symbol] ?? EMPTY_MARKET_STATE
        )
      ).sort((a, b) => b.strength - a.strength),
    [marketStates]
  );

  const filteredAnalyses = analyses.filter(
    (analysis) =>
      filter === "ALL" || analysis.direction === filter
  );

  const connectedCount = analyses.filter(
    (analysis) => analysis.status === "Connected"
  ).length;

  const bullishCount = analyses.filter(
    (analysis) => analysis.direction === "BULLISH"
  ).length;

  const bearishCount = analyses.filter(
    (analysis) => analysis.direction === "BEARISH"
  ).length;

  const neutralCount = analyses.filter(
    (analysis) => analysis.direction === "NEUTRAL"
  ).length;

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-[#263247] bg-gradient-to-br from-[#142638] via-[#0D1728] to-[#080D18] p-5 shadow-2xl shadow-black/20 sm:p-7">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[#00D68F]/10 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-6 xl:flex-row xl:items-end">
          <div className="max-w-2xl">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-[#00D68F]/25 bg-[#00D68F]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#00D68F]">
                F4FX Intelligence
              </span>
              <span className="flex items-center gap-2 rounded-full border border-[#263247] bg-[#080D18]/70 px-3 py-1 text-[10px] font-semibold text-gray-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#00D68F]" />
                {connectedCount} / {MARKETS.length} FEEDS CONNECTED
              </span>
            </div>

            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Smart Market Scanner
            </h2>

            <p className="mt-3 max-w-xl text-sm leading-6 text-gray-400">
              Monitor multiple Deriv synthetic markets, compare technical
              conditions and identify where indicator alignment is strongest.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="min-w-0 rounded-2xl border border-[#00D68F]/20 bg-[#00D68F]/5 p-3 sm:min-w-24 sm:p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                Bullish
              </p>
              <p className="mt-2 text-2xl font-bold text-[#00D68F]">
                {bullishCount}
              </p>
            </div>

            <div className="min-w-0 rounded-2xl border border-red-400/20 bg-red-400/5 p-3 sm:min-w-24 sm:p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                Bearish
              </p>
              <p className="mt-2 text-2xl font-bold text-red-400">
                {bearishCount}
              </p>
            </div>

            <div className="min-w-0 rounded-2xl border border-[#263247] bg-[#080D18]/60 p-3 sm:min-w-24 sm:p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                Neutral
              </p>
              <p className="mt-2 text-2xl font-bold text-white">
                {neutralCount}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[#263247] bg-[#0B1220] p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-base font-bold text-white">
              Market opportunities
            </h3>
            <p className="mt-1 text-xs text-gray-500">
              Ranked by technical indicator alignment.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              ["ALL", "BULLISH", "BEARISH", "NEUTRAL"] as FilterType[]
            ).map((item) => (
              <button
                key={item}
                onClick={() => setFilter(item)}
                className={`rounded-lg px-3 py-2 text-[10px] font-bold tracking-wider transition-all duration-200 ${
                  filter === item
                    ? "bg-[#00D68F] text-[#06111B] shadow-lg shadow-[#00D68F]/10"
                    : "border border-[#263247] bg-[#111B2B] text-gray-400 hover:border-[#00D68F]/30 hover:text-white"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 space-y-3">
          {filteredAnalyses.map((analysis, index) => (
            <div
              key={analysis.symbol}
              className="group rounded-2xl border border-[#263247] bg-gradient-to-r from-[#111B2B] to-[#0D1728] p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#00D68F]/30 hover:shadow-xl hover:shadow-black/20 sm:p-5"
            >
              <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#263247] bg-[#080D18] text-sm font-bold text-[#00D68F]">
                    {index + 1}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-bold text-white">
                        {analysis.label}
                      </h4>
                      <DirectionBadge direction={analysis.direction} />
                    </div>

                    <p className="mt-1 text-xs text-gray-500">
                      {analysis.symbol} · {analysis.category} market
                    </p>

                    <p className="mt-3 max-w-xl text-xs leading-5 text-gray-400">
                      {analysis.reason}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:min-w-[430px]">
                  <div className="rounded-xl bg-[#080D18]/80 p-3">
                    <p className="text-[9px] uppercase tracking-wider text-gray-500">
                      Last closed price
                    </p>
                    <p className="mt-1 break-all text-sm font-bold text-white">
                      {formatPrice(analysis.price)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#080D18]/80 p-3">
                    <p className="text-[9px] uppercase tracking-wider text-gray-500">
                      RSI 14
                    </p>
                    <p className="mt-1 text-sm font-bold text-white">
                      {formatNumber(analysis.rsi)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#080D18]/80 p-3">
                    <p className="text-[9px] uppercase tracking-wider text-gray-500">
                      ATR 14
                    </p>
                    <p className="mt-1 text-sm font-bold text-white">
                      {formatPrice(analysis.atr)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#080D18]/80 p-3">
                    <p className="text-[9px] uppercase tracking-wider text-gray-500">
                      Strength score
                    </p>
                    <p className="mt-1 text-sm font-bold text-[#00D68F]">
                      {analysis.candleCount >= 50
                        ? `${analysis.strength}/100`
                        : "--"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-3 border-t border-[#263247] pt-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[10px] text-gray-500">
                  <span>
                    SMA 20:{" "}
                    <strong className="text-gray-300">
                      {formatPrice(analysis.sma20)}
                    </strong>
                  </span>
                  <span>
                    SMA 50:{" "}
                    <strong className="text-gray-300">
                      {formatPrice(analysis.sma50)}
                    </strong>
                  </span>
                  <span>
                    MACD:{" "}
                    <strong className="text-gray-300">
                      {formatPrice(analysis.macd)}
                    </strong>
                  </span>
                  <span>
                    ATR %:{" "}
                    <strong className="text-gray-300">
                      {analysis.volatilityPercent === null
                        ? "--"
                        : `${analysis.volatilityPercent.toFixed(3)}%`}
                    </strong>
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                  <span className="flex items-center gap-2 text-[10px] font-semibold text-gray-500">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        analysis.status === "Connected"
                          ? "bg-[#00D68F]"
                          : analysis.status === "Error"
                            ? "bg-red-400"
                            : "bg-yellow-400"
                      }`}
                    />
                    {analysis.status.toUpperCase()}
                  </span>

                  <button
                    onClick={() => onSelectMarket(analysis.symbol)}
                    className="rounded-lg bg-[#00D68F] px-4 py-2.5 text-xs font-bold text-[#06111B] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#00E99A] hover:shadow-lg hover:shadow-[#00D68F]/20"
                  >
                    Open in terminal
                  </button>
                </div>
              </div>

              {analysis.error && (
                <p className="mt-3 text-[10px] text-red-400">
                  {analysis.error}
                </p>
              )}
            </div>
          ))}

          {filteredAnalyses.length === 0 && (
            <div className="rounded-xl border border-dashed border-[#263247] p-8 text-center">
              <p className="text-sm font-semibold text-white">
                No markets match this filter.
              </p>
              <p className="mt-2 text-xs text-gray-500">
                Try another direction filter.
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-[#263247] bg-[#0B1220] p-4 sm:p-5">
        <h3 className="text-sm font-bold text-white">
          How the scanner ranks markets
        </h3>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Price vs SMA 20", "20 points"],
            ["SMA 20 vs SMA 50", "25 points"],
            ["MACD momentum", "20 points"],
            ["RSI and price movement", "35 points"],
          ].map(([label, points]) => (
            <div
              key={label}
              className="rounded-xl border border-[#263247] bg-[#111827] p-3"
            >
              <p className="text-xs text-gray-400">{label}</p>
              <p className="mt-2 text-sm font-bold text-[#00D68F]">
                {points}
              </p>
            </div>
          ))}
        </div>

        <p className="mt-4 text-[11px] leading-5 text-gray-500">
          Scores represent technical indicator agreement, not the probability
          of a profitable trade. Analysis uses completed one-minute candles.
          Market conditions can change, and these observations do not guarantee
          future price movements or trading outcomes.
        </p>
      </section>
    </div>
  );
}
