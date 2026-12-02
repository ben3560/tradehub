
"use client";

import { useEffect, useState } from "react";

type Market = {
  symbol: string;
  name: string;
  price: string;
};

type ConnectionStatus =
  | "connecting"
  | "connected"
  | "live"
  | "reconnecting"
  | "error";

const markets: Market[] = [
  { symbol: "R_75", name: "Volatility 75", price: "Connecting..." },
  { symbol: "R_100", name: "Volatility 100", price: "Connecting..." },
  { symbol: "BOOM500", name: "Boom 500", price: "Connecting..." },
  { symbol: "CRASH500", name: "Crash 500", price: "Connecting..." },
];

export default function LiveMarketTicker() {
  const [prices, setPrices] = useState<Market[]>(markets);
  const [status, setStatus] =
    useState<ConnectionStatus>("connecting");

  useEffect(() => {
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let reconnectAttempt = 0;
    let stopped = false;

    const connect = () => {
      if (stopped) return;

      setStatus(
        reconnectAttempt === 0 ? "connecting" : "reconnecting"
      );

      const currentSocket = new WebSocket(
        "wss://api.derivws.com/trading/v1/options/ws/public"
      );

      socket = currentSocket;

      currentSocket.onopen = () => {
        if (stopped || socket !== currentSocket) return;

        setStatus("connected");

        markets.forEach((market) => {
          currentSocket.send(
            JSON.stringify({
              ticks: market.symbol,
              subscribe: 1,
            })
          );
        });
      };

      currentSocket.onmessage = (event) => {
        if (stopped || socket !== currentSocket) return;

        try {
          const data = JSON.parse(event.data);

          if (data.error) {
            console.error("Deriv market error:", data.error);
            return;
          }

          if (data.tick) {
            setPrices((current) =>
              current.map((market) =>
                market.symbol === data.tick.symbol
                  ? {
                      ...market,
                      price: Number(data.tick.quote).toLocaleString(
                        "en-US",
                        { maximumFractionDigits: 4 }
                      ),
                    }
                  : market
              )
            );

            setStatus("live");
            reconnectAttempt = 0;
          }
        } catch (error) {
          console.error("Market data parsing error:", error);
        }
      };

      currentSocket.onerror = () => {
        if (stopped || socket !== currentSocket) return;

        setStatus("reconnecting");
        currentSocket.close();
      };

      currentSocket.onclose = () => {
        if (stopped || socket !== currentSocket) return;

        setStatus("reconnecting");

        const delay = Math.min(
          1000 * Math.pow(2, reconnectAttempt),
          30000
        );

        reconnectAttempt += 1;

        reconnectTimer = setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      stopped = true;

      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }

      socket?.close();
    };
  }, []);

  const statusConfig = {
    connecting: {
      label: "CONNECTING",
      color: "text-yellow-400",
    },
    connected: {
      label: "CONNECTED · WAITING FOR PRICES",
      color: "text-blue-400",
    },
    live: {
      label: "● LIVE PRICES",
      color: "text-green-400",
    },
    reconnecting: {
      label: "RECONNECTING",
      color: "text-yellow-400",
    },
    error: {
      label: "CONNECTION ERROR",
      color: "text-red-400",
    },
  };

  return (
    <div className="mt-6 rounded-xl border border-gray-800 bg-[#111827] p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-lg font-semibold">Live Markets</h3>

        <span
          className={`text-xs font-semibold ${statusConfig[status].color}`}
        >
          {statusConfig[status].label}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {prices.map((market) => (
          <div
            key={market.symbol}
            className="rounded-lg border border-gray-800 bg-[#0b1220] p-4"
          >
            <p className="text-sm text-gray-400">
              {market.name}
            </p>

            <p className="mt-2 text-xl font-bold text-white">
              {market.price}
            </p>

            <p className="mt-1 text-xs text-green-400">
              {market.symbol}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
