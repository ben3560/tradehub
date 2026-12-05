
"use client";

import { useEffect, useState } from "react";

type Candle = {
  epoch: number;
  open: number;
  high: number;
  low: number;
  close: number;
};

type Market = {
  symbol: string;
  name: string;
};

type MarketResult = {
  candles: Candle[];
  status: string;
  error: string;
};

const MARKETS: Market[] = [
  { symbol: "R_75", name: "Volatility 75" },
  { symbol: "R_100", name: "Volatility 100" },
  { symbol: "BOOM500", name: "Boom 500" },
  { symbol: "CRASH500", name: "Crash 500" },
];

function calculateMetrics(candles: Candle[]) {
  if (candles.length < 30) return null;

  const sorted = [...candles].sort((a, b) => a.epoch - b.epoch);

  const ranges = sorted.slice(1).map((candle, index) => {
    const previousClose = sorted[index].close;

    return Math.max(
      candle.high - candle.low,
      Math.abs(candle.high - previousClose),
      Math.abs(candle.low - previousClose)
    );
  });

  const recent = ranges.slice(-14);
  const previous = ranges.slice(-28, -14);

  const atr =
    recent.reduce((sum, value) => sum + value, 0) / 14;

  const previousAtr =
    previous.reduce((sum, value) => sum + value, 0) / 14;

  const ratio = previousAtr > 0 ? atr / previousAtr : 1;

  let classification = "Moderate";
  let trend = "Stable";

  if (ratio < 0.8) {
    classification = "Low";
  } else if (ratio > 1.6) {
    classification = "Very High";
  } else if (ratio > 1.2) {
    classification = "High";
  }

  if (ratio > 1.1) {
    trend = "Increasing";
  } else if (ratio < 0.9) {
    trend = "Decreasing";
  }

  return {
    atr,
    previousAtr,
    ratio,
    classification,
    trend,
  };
}

export default function MarketComparison() {
  const [results, setResults] = useState<Record<string, MarketResult>>({
    R_75: { candles: [], status: "Connecting", error: "" },
    R_100: { candles: [], status: "Connecting", error: "" },
    BOOM500: { candles: [], status: "Connecting", error: "" },
    CRASH500: { candles: [], status: "Connecting", error: "" },
  });

  useEffect(() => {
    let active = true;
    const connections: WebSocket[] = [];

    MARKETS.forEach((market, index) => {
      const ws = new WebSocket(
        "wss://api.derivws.com/trading/v1/options/ws/public"
      );

      connections.push(ws);

      const updateStatus = (
        status: string,
        error = ""
      ) => {
        if (!active) return;

        setResults((previous) => ({
          ...previous,
          [market.symbol]: {
            ...previous[market.symbol],
            status,
            error,
          },
        }));
      };

      ws.onopen = () => {
        if (!active) return;

        updateStatus("Loading candles");

        ws.send(
          JSON.stringify({
            ticks_history: market.symbol,
            count: 60,
            end: "latest",
            style: "candles",
            granularity: 60,
            subscribe: 1,
            req_id: 800 + index,
          })
        );
      };

      ws.onmessage = (event) => {
        if (!active) return;

        try {
          const message = JSON.parse(event.data);

          if (message.error) {
            updateStatus(
              "Unavailable",
              message.error.message || "Market feed error"
            );
            return;
          }

          if (Array.isArray(message.candles)) {
            const candles: Candle[] = message.candles.map(
              (item: Candle) => ({
                epoch: Number(item.epoch),
                open: Number(item.open),
                high: Number(item.high),
                low: Number(item.low),
                close: Number(item.close),
              })
            );

            setResults((previous) => ({
              ...previous,
              [market.symbol]: {
                candles,
                status: "Live",
                error: "",
              },
            }));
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

            setResults((previous) => {
              const current = previous[market.symbol];

              const candles = current.candles.filter(
                (candle) => candle.epoch !== updatedCandle.epoch
              );

              return {
                ...previous,
                [market.symbol]: {
                  candles: [...candles, updatedCandle]
                    .sort((a, b) => a.epoch - b.epoch)
                    .slice(-60),
                  status: "Live",
                  error: "",
                },
              };
            });
          }
        } catch {
          updateStatus("Data error", "Unable to process market data.");
        }
      };

      ws.onerror = () => {
        updateStatus("Connection error", "Market feed connection failed.");
      };

      ws.onclose = () => {
        if (active) {
          updateStatus("Disconnected");
        }
      };
    });

    return () => {
      active = false;
      connections.forEach((ws) => ws.close());
    };
  }, []);

  const formatNumber = (value: number) =>
    value.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });

  const classificationColor = (classification: string) => {
    if (classification === "Very High" || classification === "High") {
      return "text-red-400";
    }

    if (classification === "Low") {
      return "text-emerald-400";
    }

    return "text-yellow-400";
  };

  return (
    <section className="space-y-5 rounded-xl border border-gray-800 bg-[#111827] p-6">
      <div>
        <h4 className="text-xl font-semibold">
          Live Market Comparison
        </h4>
        <p className="mt-2 text-sm text-gray-400">
          Compare volatility conditions across all four markets simultaneously.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[650px] text-left text-sm">
          <thead>
            <tr className="border-b border-gray-700 text-gray-400">
              <th className="p-3">Market</th>
              <th className="p-3">ATR (14)</th>
              <th className="p-3">Volatility</th>
              <th className="p-3">Condition</th>
              <th className="p-3">Feed</th>
            </tr>
          </thead>

          <tbody>
            {MARKETS.map((market) => {
              const result = results[market.symbol];
              const metrics = calculateMetrics(result.candles);

              return (
                <tr
                  key={market.symbol}
                  className="border-b border-gray-800 last:border-0"
                >
                  <td className="p-3 font-medium text-white">
                    {market.name}
                  </td>

                  <td className="p-3 text-gray-200">
                    {metrics ? formatNumber(metrics.atr) : "—"}
                  </td>

                  <td className={`p-3 font-semibold ${
                    metrics
                      ? classificationColor(metrics.classification)
                      : "text-gray-500"
                  }`}>
                    {metrics?.classification ?? "Calculating"}
                  </td>

                  <td className="p-3 text-gray-300">
                    {metrics?.trend ?? "—"}
                  </td>

                  <td className="p-3">
                    <span className={
                      result.status === "Live"
                        ? "text-emerald-400"
                        : result.status === "Connection error" ||
                            result.status === "Unavailable"
                          ? "text-red-400"
                          : "text-yellow-400"
                    }>
                      {result.status}
                    </span>
                    {result.error && (
                      <p className="mt-1 max-w-40 text-xs text-red-400">
                        {result.error}
                      </p>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="text-xs leading-5 text-gray-500">
        ATR is calculated from the latest 14 true ranges. Volatility
        classifications compare each market with its own preceding
        14-candle ATR; they are not absolute comparisons between
        different market instruments.
      </p>
    </section>
  );
}
