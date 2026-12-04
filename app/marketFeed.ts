
import type { MarketCandle } from "./strategyEngine";

const DERIV_WS_URL =
  "wss://api.derivws.com/trading/v1/options/ws/public";

export type MarketFeedStatus =
  | "Connecting"
  | "Connected"
  | "Disconnected"
  | "Error";

type FeedCallbacks = {
  onCandles: (candles: MarketCandle[]) => void;
  onStatus?: (status: MarketFeedStatus) => void;
  onError?: (message: string) => void;
};

export function createMarketFeed(
  symbol: string,
  granularity: number,
  callbacks: FeedCallbacks
) {
  let socket: WebSocket | null = null;
  let closed = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectAttempts = 0;

  const candles: MarketCandle[] = [];

  const connect = () => {
    if (closed) return;

    callbacks.onStatus?.("Connecting");

    const currentSocket = new WebSocket(DERIV_WS_URL);
    socket = currentSocket;

    currentSocket.onopen = () => {
      if (closed || socket !== currentSocket) return;

      reconnectAttempts = 0;
      callbacks.onStatus?.("Connected");

      currentSocket.send(
        JSON.stringify({
          ticks_history: symbol,
          end: "latest",
          count: 100,
          style: "candles",
          granularity,
          subscribe: 1,
          req_id: 1,
        })
      );
    };

    currentSocket.onmessage = (event) => {
      if (closed || socket !== currentSocket) return;

      try {
        const response = JSON.parse(event.data);

        if (response.error) {
          callbacks.onError?.(
            response.error.message || "Market feed error."
          );
          return;
        }

        if (response.candles) {
          candles.length = 0;

          for (const candle of response.candles) {
            candles.push({
              open: Number(candle.open),
              high: Number(candle.high),
              low: Number(candle.low),
              close: Number(candle.close),
              epoch: Number(candle.epoch),
            });
          }

          callbacks.onCandles(candles.slice(0, -1));
        }

        if (response.ohlc) {
          const item = response.ohlc;

          const updatedCandle: MarketCandle = {
            open: Number(item.open),
            high: Number(item.high),
            low: Number(item.low),
            close: Number(item.close),
            epoch: Number(item.open_time),
          };

          const existingIndex = candles.findIndex(
            (candle) => candle.epoch === updatedCandle.epoch
          );

          if (existingIndex >= 0) {
            candles[existingIndex] = updatedCandle;
          } else {
            const previousCandles = [...candles];

            if (previousCandles.length > 0) {
              callbacks.onCandles(previousCandles);
            }

            candles.push(updatedCandle);
          }

          if (candles.length > 200) {
            candles.shift();
          }
        }
      } catch {
        callbacks.onError?.("Unable to process market data.");
      }
    };

    currentSocket.onerror = () => {
      if (closed || socket !== currentSocket) return;

      callbacks.onStatus?.("Error");
      callbacks.onError?.("Market connection failed.");

      currentSocket.close();
    };

    currentSocket.onclose = () => {
      if (socket !== currentSocket) return;

      socket = null;

      if (closed) return;

      callbacks.onStatus?.("Disconnected");

      reconnectAttempts += 1;

      const delay = Math.min(
        1000 * Math.pow(2, reconnectAttempts - 1),
        15000
      );

      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, delay);
    };
  };

  connect();

  return {
    disconnect() {
      closed = true;

      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }

      if (socket) {
        const currentSocket = socket;
        socket = null;
        currentSocket.close();
      }

      callbacks.onStatus?.("Disconnected");
    },
  };
}
