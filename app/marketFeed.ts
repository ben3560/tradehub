
import type { MarketCandle } from "./strategyEngine";

const DERIV_WS_URL =
  "wss://api.derivws.com/trading/v1/options/ws/public";

const MAX_CANDLES = 200;
const MAX_RECONNECT_DELAY = 15000;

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

function parseCandle(value: any): MarketCandle | null {
  const candle: MarketCandle = {
    open: Number(value.open),
    high: Number(value.high),
    low: Number(value.low),
    close: Number(value.close),
    epoch: Number(value.epoch ?? value.open_time),
  };

  if (
    !Number.isFinite(candle.open) ||
    !Number.isFinite(candle.high) ||
    !Number.isFinite(candle.low) ||
    !Number.isFinite(candle.close) ||
    !Number.isFinite(candle.epoch) ||
    candle.open <= 0 ||
    candle.high <= 0 ||
    candle.low <= 0 ||
    candle.close <= 0
  ) {
    return null;
  }

  return candle;
}

export function createMarketFeed(
  symbol: string,
  granularity: number,
  callbacks: FeedCallbacks
) {
  let socket: WebSocket | null = null;
  let closed = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectAttempts = 0;

  let candles: MarketCandle[] = [];

  const publishClosedCandles = () => {
    callbacks.onCandles(candles.slice(0, -1));
  };

  const scheduleReconnect = () => {
    if (closed || reconnectTimer) return;

    reconnectAttempts += 1;

    const delay = Math.min(
      1000 * Math.pow(2, reconnectAttempts - 1),
      MAX_RECONNECT_DELAY
    );

    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  };

  const connect = () => {
    if (closed) return;

    callbacks.onStatus?.("Connecting");

    let currentSocket: WebSocket;

    try {
      currentSocket = new WebSocket(DERIV_WS_URL);
    } catch {
      callbacks.onStatus?.("Error");
      callbacks.onError?.("Unable to create the market connection.");
      scheduleReconnect();
      return;
    }

    socket = currentSocket;

    currentSocket.onopen = () => {
      if (closed || socket !== currentSocket) return;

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

          currentSocket.close();
          return;
        }

        if (response.candles && Array.isArray(response.candles)) {
          const received = response.candles
            .map(parseCandle)
            .filter(
              (candle: MarketCandle | null): candle is MarketCandle =>
                candle !== null
            )
            .sort(
              (a: MarketCandle, b: MarketCandle) =>
                (a.epoch ?? 0) - (b.epoch ?? 0)
            );

          candles = received.slice(-MAX_CANDLES);

          if (candles.length >= 2) {
            publishClosedCandles();
          }

          reconnectAttempts = 0;
          callbacks.onStatus?.("Connected");
        }

        if (response.ohlc) {
          const updatedCandle = parseCandle(response.ohlc);

          if (!updatedCandle) {
            callbacks.onError?.("Received invalid candle data.");
            return;
          }

          const latest = candles[candles.length - 1];

          if (!latest) {
            candles.push(updatedCandle);
            return;
          }

          if (updatedCandle.epoch === latest.epoch) {
            // Update the currently forming candle.
            candles[candles.length - 1] = updatedCandle;
            return;
          }

          if ((updatedCandle.epoch ?? 0) < (latest.epoch ?? 0)) {
            // Ignore older or out-of-order candle updates.
            return;
          }

          // A new candle means the previous candle has closed.
          candles.push(updatedCandle);

          if (candles.length > MAX_CANDLES) {
            candles = candles.slice(-MAX_CANDLES);
          }

          publishClosedCandles();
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
      scheduleReconnect();
    };
  };

  connect();

  return {
    disconnect() {
      if (closed) return;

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
