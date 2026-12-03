
"use client";

import { useEffect, useRef, useState } from "react";
import {
  createChart,
  ColorType,
  CandlestickSeries,
  type UTCTimestamp,
} from "lightweight-charts";

const MARKETS = [
  { label: "Volatility 75", symbol: "R_75" },
  { label: "Volatility 100", symbol: "R_100" },
  { label: "Boom 500", symbol: "BOOM500" },
  { label: "Crash 500", symbol: "CRASH500" },
];

const TIMEFRAMES = [
  { label: "1m", seconds: 60 },
  { label: "5m", seconds: 300 },
  { label: "15m", seconds: 900 },
  { label: "1h", seconds: 3600 },
];

type Candle = {
  epoch?: number;
  open_time?: number;
  open: number | string;
  high: number | string;
  low: number | string;
  close: number | string;
};

export default function TradingChart() {
  const chartContainer = useRef<HTMLDivElement>(null);

  const [symbol, setSymbol] = useState("R_75");
  const [timeframe, setTimeframe] = useState(60);
  const [status, setStatus] = useState("CONNECTING");
  const [lastPrice, setLastPrice] = useState("--");

  useEffect(() => {
    if (!chartContainer.current) return;

    const chart = createChart(chartContainer.current, {
      width: chartContainer.current.clientWidth,
      height: 430,
      layout: {
        background: {
          type: ColorType.Solid,
          color: "#0b1220",
        },
        textColor: "#9ca3af",
        fontFamily: "Arial, sans-serif",
      },
      grid: {
        vertLines: { color: "#172033" },
        horzLines: { color: "#172033" },
      },
      rightPriceScale: {
        borderColor: "#263247",
      },
      timeScale: {
        borderColor: "#263247",
        timeVisible: true,
        secondsVisible: false,
      },
      crosshair: {
        vertLine: { color: "#64748b" },
        horzLine: { color: "#64748b" },
      },
    });

    const candles = chart.addSeries(CandlestickSeries, {
      upColor: "#00D68F",
      downColor: "#ef4444",
      borderUpColor: "#00D68F",
      borderDownColor: "#ef4444",
      wickUpColor: "#00D68F",
      wickDownColor: "#ef4444",
    });

    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectDelay = 2000;
    let disposed = false;

    const connect = () => {
      if (disposed) return;

      setStatus("CONNECTING");

      socket = new WebSocket(
        "wss://api.derivws.com/trading/v1/options/ws/public"
      );

      socket.onopen = () => {
        if (disposed) return;

        reconnectDelay = 2000;
        setStatus("CONNECTED");

        socket?.send(
          JSON.stringify({
            ticks_history: symbol,
            adjust_start_time: 1,
            count: 100,
            end: "latest",
            style: "candles",
            granularity: timeframe,
            subscribe: 1,
            req_id: 1,
          })
        );
      };

      socket.onmessage = (event) => {
        if (disposed) return;

        try {
          const message = JSON.parse(String(event.data));

          if (message.error) {
            console.error("Deriv chart error:", message.error.message);
            setStatus("ERROR");
            return;
          }

          if (message.candles && Array.isArray(message.candles)) {
            const history = message.candles
              .map((candle: Candle) => ({
                time: Number(candle.epoch ?? candle.open_time) as UTCTimestamp,
                open: Number(candle.open),
                high: Number(candle.high),
                low: Number(candle.low),
                close: Number(candle.close),
              }))
              .filter(
                (candle: {
                  time: number;
                  open: number;
                  high: number;
                  low: number;
                  close: number;
                }) =>
                  Number.isFinite(candle.time) &&
                  Number.isFinite(candle.open) &&
                  Number.isFinite(candle.high) &&
                  Number.isFinite(candle.low) &&
                  Number.isFinite(candle.close)
              );

            if (history.length > 0) {
              candles.setData(history);
              chart.timeScale().fitContent();

              const latest = history[history.length - 1];
              setLastPrice(latest.close.toFixed(2));
              setStatus("LIVE");
            }
          }

          if (message.ohlc) {
            const candle = message.ohlc;

            const time = Number(
              candle.open_time ?? candle.epoch
            );

            const updatedCandle = {
              time: time as UTCTimestamp,
              open: Number(candle.open),
              high: Number(candle.high),
              low: Number(candle.low),
              close: Number(candle.close),
            };

            if (
              Number.isFinite(time) &&
              Number.isFinite(updatedCandle.open) &&
              Number.isFinite(updatedCandle.high) &&
              Number.isFinite(updatedCandle.low) &&
              Number.isFinite(updatedCandle.close)
            ) {
              candles.update(updatedCandle);
              setLastPrice(updatedCandle.close.toFixed(2));
              setStatus("LIVE");
            }
          }
        } catch (error) {
          console.error("Chart message error:", error);
        }
      };

      socket.onerror = () => {
        if (!disposed) setStatus("RECONNECTING");
        socket?.close();
      };

      socket.onclose = () => {
        if (disposed) return;

        setStatus("RECONNECTING");

        reconnectTimer = setTimeout(() => {
          connect();
        }, reconnectDelay);

        reconnectDelay = Math.min(reconnectDelay * 2, 30000);
      };
    };

    connect();

    const resizeObserver = new ResizeObserver(() => {
      if (chartContainer.current) {
        chart.applyOptions({
          width: chartContainer.current.clientWidth,
        });
      }
    });

    resizeObserver.observe(chartContainer.current);

    return () => {
      disposed = true;

      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }

      resizeObserver.disconnect();
      socket?.close();
      chart.remove();
    };
  }, [symbol, timeframe]);

  return (
    <div className="w-full overflow-hidden rounded-xl border border-[#1e293b] bg-[#0b1220]">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1e293b] p-4">
        <div>
          <p className="text-xs text-gray-500">MARKET</p>

          <select
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            className="mt-1 bg-transparent text-sm font-semibold text-white outline-none"
          >
            {MARKETS.map((market) => (
              <option
                key={market.symbol}
                value={market.symbol}
                className="bg-[#0b1220]"
              >
                {market.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <p className="text-xs text-gray-500">LIVE PRICE</p>
          <p className="mt-1 text-lg font-bold text-white">
            {lastPrice}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500">CONNECTION</p>
          <p
            className={`mt-1 text-xs font-semibold ${
              status === "LIVE"
                ? "text-[#00D68F]"
                : status === "ERROR"
                ? "text-red-400"
                : "text-yellow-400"
            }`}
          >
            {status}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-[#1e293b] px-4 py-3">
        {TIMEFRAMES.map((item) => (
          <button
            key={item.seconds}
            onClick={() => setTimeframe(item.seconds)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              timeframe === item.seconds
                ? "bg-[#00D68F] text-[#06111b]"
                : "bg-[#172033] text-gray-400 hover:text-white"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div ref={chartContainer} className="w-full" />
    </div>
  );
}
