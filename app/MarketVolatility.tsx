
"use client";

import { useEffect, useState } from "react";

type Candle = {
  epoch: number;
  open: number;
  high: number;
  low: number;
  close: number;
};

type AtrPoint = {
  epoch: number;
  value: number;
};

type VolatilityAnalysis = {
  averageRange: number;
  atr: number;
  previousAtr: number;
  recentHigh: number;
  recentLow: number;
  volatilityPercent: number;
  classification: string;
  trend: string;
};

const MARKET_OPTIONS = [
  { value: "R_75", label: "Volatility 75 Index" },
  { value: "R_100", label: "Volatility 100 Index" },
  { value: "BOOM500", label: "Boom 500 Index" },
  { value: "CRASH500", label: "Crash 500 Index" },
];

function calculateAtrHistory(candles: Candle[]): AtrPoint[] {
  const sorted = [...candles].sort((a, b) => a.epoch - b.epoch);

  const trueRanges = sorted.slice(1).map((candle, index) => {
    const previousClose = sorted[index].close;

    return {
      epoch: candle.epoch,
      value: Math.max(
        candle.high - candle.low,
        Math.abs(candle.high - previousClose),
        Math.abs(candle.low - previousClose)
      ),
    };
  });

  const history: AtrPoint[] = [];

  for (let i = 13; i < trueRanges.length; i++) {
    const period = trueRanges.slice(i - 13, i + 1);

    const atr =
      period.reduce((sum, item) => sum + item.value, 0) / 14;

    history.push({
      epoch: trueRanges[i].epoch,
      value: atr,
    });
  }

  return history.slice(-40);
}

function analyseVolatility(candles: Candle[]): VolatilityAnalysis | null {
  if (candles.length < 30) return null;

  const sorted = [...candles].sort((a, b) => a.epoch - b.epoch);

  const trueRanges = sorted.slice(1).map((candle, index) => {
    const previousClose = sorted[index].close;

    return Math.max(
      candle.high - candle.low,
      Math.abs(candle.high - previousClose),
      Math.abs(candle.low - previousClose)
    );
  });

  const recentRanges = trueRanges.slice(-14);
  const previousRanges = trueRanges.slice(-28, -14);

  const atr =
    recentRanges.reduce((sum, value) => sum + value, 0) /
    recentRanges.length;

  const previousAtr =
    previousRanges.reduce((sum, value) => sum + value, 0) /
    previousRanges.length;

  const averageRange =
    sorted
      .slice(-14)
      .reduce((sum, candle) => sum + candle.high - candle.low, 0) /
    14;

  const recentCandles = sorted.slice(-20);

  const recentHigh = Math.max(
    ...recentCandles.map((candle) => candle.high)
  );

  const recentLow = Math.min(
    ...recentCandles.map((candle) => candle.low)
  );

  const ratio = previousAtr > 0 ? atr / previousAtr : 1;

  let classification = "Moderate";

  if (ratio < 0.8) {
    classification = "Low";
  } else if (ratio <= 1.2) {
    classification = "Moderate";
  } else if (ratio <= 1.6) {
    classification = "High";
  } else {
    classification = "Very High";
  }

  let trend = "Stable";

  if (ratio > 1.1) {
    trend = "Increasing";
  } else if (ratio < 0.9) {
    trend = "Decreasing";
  }

  const latestClose = sorted[sorted.length - 1].close;

  return {
    averageRange,
    atr,
    previousAtr,
    recentHigh,
    recentLow,
    volatilityPercent:
      latestClose > 0 ? (atr / latestClose) * 100 : 0,
    classification,
    trend,
  };
}

function AtrHistoryChart({ history }: { history: AtrPoint[] }) {
  if (history.length < 2) {
    return (
      <div className="flex h-48 items-center justify-center text-sm text-gray-500">
        Collecting ATR history...
      </div>
    );
  }

  const values = history.map((point) => point.value);
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const range = maximum - minimum || 1;

  const points = history
    .map((point, index) => {
      const x = 12 + (index / (history.length - 1)) * 576;
      const y = 150 - ((point.value - minimum) / range) * 125;

      return `${x},${y}`;
    })
    .join(" ");

  const latest = history[history.length - 1];

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-400">
          Average True Range over recent candles
        </p>
        <p className="text-sm font-semibold text-emerald-400">
          Latest: {latest.value.toFixed(4)}
        </p>
      </div>

      <svg
        viewBox="0 0 600 180"
        className="h-52 w-full overflow-visible"
        role="img"
        aria-label="ATR history line chart"
      >
        {[25, 66, 108, 150].map((y) => (
          <line
            key={y}
            x1="12"
            y1={y}
            x2="588"
            y2={y}
            stroke="#374151"
            strokeDasharray="4 5"
            strokeWidth="1"
          />
        ))}

        <polyline
          points={points}
          fill="none"
          stroke="#00D68F"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <circle
          cx="588"
          cy={150 - ((latest.value - minimum) / range) * 125}
          r="5"
          fill="#00D68F"
        />
      </svg>

      <div className="mt-2 flex justify-between text-xs text-gray-500">
        <span>Oldest reading</span>
        <span>Latest reading</span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-lg bg-[#080d18] p-3">
          <p className="text-xs text-gray-500">Lowest ATR</p>
          <p className="mt-1 font-semibold text-white">
            {minimum.toFixed(4)}
          </p>
        </div>

        <div className="rounded-lg bg-[#080d18] p-3">
          <p className="text-xs text-gray-500">Highest ATR</p>
          <p className="mt-1 font-semibold text-white">
            {maximum.toFixed(4)}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function MarketVolatility() {
  const [market, setMarket] = useState("R_75");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [status, setStatus] = useState("Connecting...");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    setCandles([]);
    setError("");
    setStatus("Connecting...");

    const ws = new WebSocket(
      "wss://api.derivws.com/trading/v1/options/ws/public"
    );

    ws.onopen = () => {
      if (!active) return;

      setStatus("Connected — loading candles");

      ws.send(
        JSON.stringify({
          ticks_history: market,
          count: 60,
          end: "latest",
          style: "candles",
          granularity: 60,
          subscribe: 1,
          req_id: 701,
        })
      );
    };

    ws.onmessage = (event) => {
      if (!active) return;

      try {
        const message = JSON.parse(event.data);

        if (message.error) {
          setError(
            message.error.message || "Unable to load market data."
          );
          setStatus("Data unavailable");
          return;
        }

        if (Array.isArray(message.candles)) {
          const historicalCandles: Candle[] = message.candles.map(
            (item: Candle) => ({
              epoch: Number(item.epoch),
              open: Number(item.open),
              high: Number(item.high),
              low: Number(item.low),
              close: Number(item.close),
            })
          );

          setCandles(historicalCandles);
          setStatus("Live market data");
        }

        if (message.ohlc) {
          const item = message.ohlc;

          const updatedCandle: Candle = {
            epoch: Number(item.epoch),
            open: Number(item.open),
            high: Number(item.high),
            low: Number(item.low),
            close: Number(item.close),
          };

          setCandles((previous) => {
            const existing = previous.filter(
              (candle) => candle.epoch !== updatedCandle.epoch
            );

            return [...existing, updatedCandle]
              .sort((a, b) => a.epoch - b.epoch)
              .slice(-60);
          });

          setStatus("Live market data");
        }
      } catch {
        setError("Unable to process the market data.");
        setStatus("Data error");
      }
    };

    ws.onerror = () => {
      if (!active) return;

      setError("Market data connection failed.");
      setStatus("Connection error");
    };

    ws.onclose = () => {
      if (active) {
        setStatus("Disconnected");
      }
    };

    return () => {
      active = false;
      ws.close();
    };
  }, [market]);

  const analysis = analyseVolatility(candles);
  const atrHistory = calculateAtrHistory(candles);

  const formatPrice = (value: number) =>
    value.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });

  const classificationColor =
    analysis?.classification === "Very High" ||
    analysis?.classification === "High"
      ? "text-red-400"
      : analysis?.classification === "Low"
        ? "text-emerald-400"
        : "text-yellow-400";

  return (
    <section className="space-y-5 rounded-xl border border-gray-800 bg-[#111827] p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h4 className="text-xl font-semibold">
            Market Volatility Analysis
          </h4>
          <p className="mt-2 text-sm text-gray-400">
            Live analysis of market movement using one-minute candles.
          </p>
        </div>

        <span className="rounded-full border border-gray-700 px-3 py-1 text-xs text-gray-300">
          {status}
        </span>
      </div>

      <div>
        <label className="block text-sm text-gray-400">
          Select market
        </label>

        <select
          value={market}
          onChange={(event) => setMarket(event.target.value)}
          className="mt-2 w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white md:max-w-sm"
        >
          {MARKET_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p className="rounded-lg border border-red-900 bg-red-950/30 p-3 text-sm text-red-400">
          {error}
        </p>
      )}

      {!analysis ? (
        <div className="rounded-lg border border-dashed border-gray-700 p-8 text-center">
          <p className="font-medium text-gray-300">
            Collecting market data
          </p>
          <p className="mt-2 text-sm text-gray-500">
            Waiting for enough candles to calculate volatility.
          </p>
          <p className="mt-3 text-xs text-gray-500">
            {candles.length} of 30 minimum candles received
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-lg bg-[#080d18] p-4">
              <p className="text-sm text-gray-400">
                Volatility Level
              </p>
              <p className={`mt-2 text-2xl font-bold ${classificationColor}`}>
                {analysis.classification}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Compared with the previous 14 candles
              </p>
            </div>

            <div className="rounded-lg bg-[#080d18] p-4">
              <p className="text-sm text-gray-400">
                Average True Range
              </p>
              <p className="mt-2 text-2xl font-bold text-white">
                {formatPrice(analysis.atr)}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Recent 14-candle ATR
              </p>
            </div>

            <div className="rounded-lg bg-[#080d18] p-4">
              <p className="text-sm text-gray-400">
                Average Candle Range
              </p>
              <p className="mt-2 text-2xl font-bold text-white">
                {formatPrice(analysis.averageRange)}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                High minus low
              </p>
            </div>

            <div className="rounded-lg bg-[#080d18] p-4">
              <p className="text-sm text-gray-400">
                Volatility Movement
              </p>
              <p className="mt-2 text-2xl font-bold text-white">
                {analysis.trend}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Compared with the previous period
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-gray-800 p-5">
            <div className="mb-5">
              <h5 className="text-lg font-semibold">
                ATR History
              </h5>
              <p className="mt-1 text-sm text-gray-400">
                Track how market volatility changes across recent candles.
              </p>
            </div>

            <AtrHistoryChart history={atrHistory} />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-gray-800 p-5">
              <p className="text-sm text-gray-400">
                Recent 20-candle high
              </p>
              <p className="mt-2 text-xl font-semibold text-emerald-400">
                {formatPrice(analysis.recentHigh)}
              </p>
            </div>

            <div className="rounded-lg border border-gray-800 p-5">
              <p className="text-sm text-gray-400">
                Recent 20-candle low
              </p>
              <p className="mt-2 text-xl font-semibold text-red-400">
                {formatPrice(analysis.recentLow)}
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-[#080d18] p-4">
            <p className="text-sm font-medium text-gray-300">
              Volatility interpretation
            </p>
            <p className="mt-2 text-sm leading-6 text-gray-400">
              {analysis.trend === "Increasing"
                ? "Recent market movement is expanding compared with the previous period."
                : analysis.trend === "Decreasing"
                  ? "Recent market movement is contracting compared with the previous period."
                  : "Recent market movement is broadly stable compared with the previous period."}
              {" "}The classification is relative to this market's recent ATR, not a prediction of its next move.
            </p>
            <p className="mt-3 text-xs text-gray-500">
              Analysis uses 60-second candles. ATR is calculated from the latest 14 true ranges and compared with the preceding 14.
            </p>
          </div>
        </>
      )}
    </section>
  );
}
