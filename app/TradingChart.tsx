
"use client";

import { useEffect, useRef, useState } from "react";
import {
  createChart,
  ColorType,
  CandlestickSeries,
  LineSeries,
  type UTCTimestamp,
} from "lightweight-charts";

const MARKETS = [
  { label: "Volatility 75 Index", symbol: "R_75" },
  { label: "Volatility 100 Index", symbol: "R_100" },
  { label: "Boom 500 Index", symbol: "BOOM500" },
  { label: "Crash 500 Index", symbol: "CRASH500" },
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

type ChartCandle = {
  time: UTCTimestamp;
  open: number;
  high: number;
  low: number;
  close: number;
};

type LinePoint = {
  time: UTCTimestamp;
  value: number;
};

function calculateSMA(data: ChartCandle[], period: number): LinePoint[] {
  const result: LinePoint[] = [];

  for (let i = period - 1; i < data.length; i++) {
    const slice = data.slice(i - period + 1, i + 1);
    const average =
      slice.reduce((total, candle) => total + candle.close, 0) / period;

    result.push({
      time: data[i].time,
      value: average,
    });
  }

  return result;
}

function calculateEMA(values: number[], period: number): number[] {
  if (values.length === 0) return [];

  const multiplier = 2 / (period + 1);
  const result: number[] = [values[0]];

  for (let i = 1; i < values.length; i++) {
    result.push(
      values[i] * multiplier + result[i - 1] * (1 - multiplier)
    );
  }

  return result;
}

function calculateRSI(data: ChartCandle[], period = 14): number | null {
  if (data.length <= period) return null;

  let gains = 0;
  let losses = 0;

  for (let i = data.length - period; i < data.length; i++) {
    const change = data[i].close - data[i - 1].close;

    if (change > 0) gains += change;
    else losses += Math.abs(change);
  }

  const averageGain = gains / period;
  const averageLoss = losses / period;

  if (averageLoss === 0) return 100;

  const relativeStrength = averageGain / averageLoss;

  return 100 - 100 / (1 + relativeStrength);
}

function calculateMACD(data: ChartCandle[]): number | null {
  if (data.length < 26) return null;

  const closes = data.map((candle) => candle.close);
  const fastEMA = calculateEMA(closes, 12);
  const slowEMA = calculateEMA(closes, 26);

  return fastEMA[fastEMA.length - 1] - slowEMA[slowEMA.length - 1];
}

function calculateBollinger(data: ChartCandle[], period = 20) {
  const upper: LinePoint[] = [];
  const lower: LinePoint[] = [];

  for (let i = period - 1; i < data.length; i++) {
    const values = data
      .slice(i - period + 1, i + 1)
      .map((candle) => candle.close);

    const average =
      values.reduce((total, value) => total + value, 0) / period;

    const variance =
      values.reduce(
        (total, value) => total + Math.pow(value - average, 2),
        0
      ) / period;

    const deviation = Math.sqrt(variance);

    upper.push({
      time: data[i].time,
      value: average + deviation * 2,
    });

    lower.push({
      time: data[i].time,
      value: average - deviation * 2,
    });
  }

  return { upper, lower };
}

function formatPrice(value: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

type TradingChartProps = {
  selectedMarketSymbol?: string;
  onSelectedMarketChange?: (symbol: string) => void;
};

export default function TradingChart({
  selectedMarketSymbol,
  onSelectedMarketChange,
}: TradingChartProps) {
  const chartContainer = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<HTMLDivElement>(null);

  const chartRef = useRef<any>(null);
  const candleSeriesRef = useRef<any>(null);
  const sma20Ref = useRef<any>(null);
  const sma50Ref = useRef<any>(null);
  const bollingerUpperRef = useRef<any>(null);
  const bollingerLowerRef = useRef<any>(null);

  const candleDataRef = useRef<ChartCandle[]>([]);
  const refreshIndicatorsRef = useRef<() => void>(() => {});
  const drawingModeRef = useRef(false);
  const priceLineRef = useRef<any>(null);

  const [symbol, setSymbol] = useState(
    selectedMarketSymbol ?? "R_75"
  );
  const [timeframe, setTimeframe] = useState(60);

  const [status, setStatus] = useState("CONNECTING");
  const [lastPrice, setLastPrice] = useState("--");
  const [previousPrice, setPreviousPrice] = useState<number | null>(null);
  const [priceDirection, setPriceDirection] = useState("neutral");

  const [showMA, setShowMA] = useState(true);
  const [showBB, setShowBB] = useState(false);
  const [drawingMode, setDrawingMode] = useState(false);

  const [rsi, setRsi] = useState<number | null>(null);
  const [macd, setMacd] = useState<number | null>(null);
  const [candleCount, setCandleCount] = useState(0);

  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const selectedMarket =
    MARKETS.find((market) => market.symbol === symbol) ?? MARKETS[0];

  useEffect(() => {
    if (
      selectedMarketSymbol &&
      MARKETS.some(
        (market) => market.symbol === selectedMarketSymbol
      )
    ) {
      setSymbol((current) =>
        current === selectedMarketSymbol
          ? current
          : selectedMarketSymbol
      );
    }
  }, [selectedMarketSymbol]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(
        document.fullscreenElement === terminalRef.current
      );
    };

    document.addEventListener(
      "fullscreenchange",
      handleFullscreenChange
    );

    return () => {
      document.removeEventListener(
        "fullscreenchange",
        handleFullscreenChange
      );
    };
  }, []);

  async function toggleFullscreen() {
    const terminal = terminalRef.current;

    if (!terminal) return;

    try {
      if (document.fullscreenElement === terminal) {
        await document.exitFullscreen();
      } else {
        await terminal.requestFullscreen();
      }
    } catch (error) {
      console.error("Fullscreen error:", error);
    }
  }

  function updateIndicators() {
    const data = candleDataRef.current;

    if (data.length === 0) return;

    if (showMA) {
      sma20Ref.current?.setData(calculateSMA(data, 20));
      sma50Ref.current?.setData(calculateSMA(data, 50));
    } else {
      sma20Ref.current?.setData([]);
      sma50Ref.current?.setData([]);
    }

    if (showBB) {
      const bands = calculateBollinger(data);
      bollingerUpperRef.current?.setData(bands.upper);
      bollingerLowerRef.current?.setData(bands.lower);
    } else {
      bollingerUpperRef.current?.setData([]);
      bollingerLowerRef.current?.setData([]);
    }

    setRsi(calculateRSI(data));
    setMacd(calculateMACD(data));
  }

  useEffect(() => {
    refreshIndicatorsRef.current = updateIndicators;
    updateIndicators();
  }, [showMA, showBB]);

  useEffect(() => {
    if (!chartContainer.current) return;

    const container = chartContainer.current;

    const chart = createChart(container, {
      width: container.clientWidth,
      height: window.innerWidth < 640 ? 340 : 460,

      layout: {
        background: {
          type: ColorType.Solid,
          color: "#0B1220",
        },
        textColor: "#94A3B8",
        fontFamily: "Inter, Arial, sans-serif",
        attributionLogo: false,
      },

      grid: {
        vertLines: {
          color: "#182438",
          style: 1,
        },
        horzLines: {
          color: "#182438",
          style: 1,
        },
      },

      rightPriceScale: {
        borderColor: "#263247",
        scaleMargins: {
          top: 0.1,
          bottom: 0.1,
        },
      },

      timeScale: {
        borderColor: "#263247",
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 8,
        barSpacing: 8,
        minBarSpacing: 3,
      },

      crosshair: {
        mode: 1,
        vertLine: {
          color: "#64748B",
          width: 1,
          style: 2,
          labelBackgroundColor: "#172033",
        },
        horzLine: {
          color: "#64748B",
          width: 1,
          style: 2,
          labelBackgroundColor: "#172033",
        },
      },

      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },

      handleScale: {
        mouseWheel: true,
        pinch: true,
        axisPressedMouseMove: true,
      },
    });

    chartRef.current = chart;

    const candles = chart.addSeries(CandlestickSeries, {
      upColor: "#00D68F",
      downColor: "#F05265",
      borderUpColor: "#00D68F",
      borderDownColor: "#F05265",
      wickUpColor: "#00D68F",
      wickDownColor: "#F05265",
      borderVisible: false,
    });

    candleSeriesRef.current = candles;

    sma20Ref.current = chart.addSeries(LineSeries, {
      color: "#FBBF24",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    sma50Ref.current = chart.addSeries(LineSeries, {
      color: "#38BDF8",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    bollingerUpperRef.current = chart.addSeries(LineSeries, {
      color: "rgba(167, 139, 250, 0.8)",
      lineWidth: 1,
      lineStyle: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    bollingerLowerRef.current = chart.addSeries(LineSeries, {
      color: "rgba(167, 139, 250, 0.8)",
      lineWidth: 1,
      lineStyle: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectDelay = 2000;
    let disposed = false;

    const updatePrice = (price: number) => {
      setLastPrice(formatPrice(price));

      if (previousPrice !== null) {
        if (price > previousPrice) setPriceDirection("up");
        else if (price < previousPrice) setPriceDirection("down");
      }

      setPreviousPrice(price);
    };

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
            count: 200,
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
            const history: ChartCandle[] = message.candles
              .map((candle: Candle) => ({
                time: Number(
                  candle.epoch ?? candle.open_time
                ) as UTCTimestamp,
                open: Number(candle.open),
                high: Number(candle.high),
                low: Number(candle.low),
                close: Number(candle.close),
              }))
              .filter(
                (candle: ChartCandle) =>
                  Number.isFinite(candle.time) &&
                  Number.isFinite(candle.open) &&
                  Number.isFinite(candle.high) &&
                  Number.isFinite(candle.low) &&
                  Number.isFinite(candle.close)
              )
              .sort(
                (a: ChartCandle, b: ChartCandle) =>
                  Number(a.time) - Number(b.time)
              );

            if (history.length > 0) {
              candleDataRef.current = history;

              candles.setData(history);
              chart.timeScale().fitContent();

              setCandleCount(history.length);

              const latest = history[history.length - 1];
              updatePrice(latest.close);

              refreshIndicatorsRef.current();
              setStatus("LIVE");
            }
          }

          if (message.ohlc) {
            const candle = message.ohlc;

            const time = Number(
              candle.open_time ?? candle.epoch
            );

            const updatedCandle: ChartCandle = {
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
              const data = candleDataRef.current;
              const last = data[data.length - 1];

              if (last && Number(updatedCandle.time) < Number(last.time)) {
                return;
              }

              if (last && updatedCandle.time === last.time) {
                data[data.length - 1] = updatedCandle;
              } else {
                data.push(updatedCandle);
              }

              candleDataRef.current = data;

              candles.update(updatedCandle);

              setCandleCount(data.length);
              updatePrice(updatedCandle.close);
              refreshIndicatorsRef.current();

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

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];

      if (!entry) return;

      const width = Math.floor(entry.contentRect.width);
      const height = width < 640 ? 340 : 460;

      if (width > 0) {
        chart.applyOptions({
          width,
          height,
        });
      }
    });

    resizeObserver.observe(container);

    const handleDrawingClick = (param: any) => {
      if (!drawingModeRef.current || !param.point) return;

      const price = candles.coordinateToPrice(param.point.y);

      if (price === null || !Number.isFinite(price)) return;

      if (priceLineRef.current) {
        candles.removePriceLine(priceLineRef.current);
      }

      priceLineRef.current = candles.createPriceLine({
        price,
        color: "#FBBF24",
        lineWidth: 2,
        lineStyle: 2,
        axisLabelVisible: true,
        title: "PRICE LEVEL",
      });

      drawingModeRef.current = false;
      setDrawingMode(false);
    };

    chart.subscribeClick(handleDrawingClick);

    return () => {
      disposed = true;

      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }

      resizeObserver.disconnect();
      chart.unsubscribeClick(handleDrawingClick);

      socket?.close();

      chart.remove();

      chartRef.current = null;
      candleSeriesRef.current = null;
      sma20Ref.current = null;
      sma50Ref.current = null;
      bollingerUpperRef.current = null;
      bollingerLowerRef.current = null;

      candleDataRef.current = [];
      priceLineRef.current = null;
    };
  }, [symbol, timeframe]);

  useEffect(() => {
    drawingModeRef.current = drawingMode;
  }, [drawingMode]);

  const connectionColor =
    status === "LIVE"
      ? "bg-[#00D68F]"
      : status === "ERROR"
        ? "bg-red-400"
        : "bg-yellow-400";

  const priceColor =
    priceDirection === "up"
      ? "text-[#00D68F]"
      : priceDirection === "down"
        ? "text-red-400"
        : "text-white";

  return (
    <div
      ref={terminalRef}
      className={`w-full min-w-0 overflow-hidden border border-[#263247] bg-[#0B1220] shadow-xl shadow-black/20 ${
        isFullscreen
          ? "h-screen overflow-y-auto rounded-none"
          : "rounded-2xl"
      }`}
    >
      {/* Market Header */}
      <div className="border-b border-[#263247] bg-gradient-to-r from-[#111D2E] to-[#0B1220] p-4 sm:p-5">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-500">
                Selected Market
              </p>

              <select
                value={symbol}
                onChange={(e) => {
                  const nextSymbol = e.target.value;

                  setSymbol(nextSymbol);
                  onSelectedMarketChange?.(nextSymbol);

                  setLastPrice("--");
                  setPreviousPrice(null);
                  setPriceDirection("neutral");
                  setCandleCount(0);
                }}
                className="mt-2 max-w-full cursor-pointer rounded-lg border border-[#263247] bg-[#111B2B] px-3 py-2 text-sm font-bold text-white outline-none transition hover:border-[#00D68F]/50 focus:border-[#00D68F]"
              >
                {MARKETS.map((market) => (
                  <option
                    key={market.symbol}
                    value={market.symbol}
                    className="bg-[#0B1220]"
                  >
                    {market.label}
                  </option>
                ))}
              </select>

              <p className="mt-2 text-xs text-gray-500">
                {selectedMarket.symbol} · Synthetic Index
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="text-left sm:text-right">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-500">
                  Live Market Price
                </p>

                <div
                  className={`mt-1 text-2xl font-bold tracking-tight transition-colors duration-300 sm:text-3xl ${priceColor}`}
                >
                  {lastPrice}
                </div>

                <div className="mt-1 flex items-center gap-2 text-xs sm:justify-end">
                  <span className="text-gray-500">Market feed</span>
                  <span
                    className={`h-2 w-2 rounded-full ${connectionColor} ${
                      status === "LIVE" ? "animate-pulse" : ""
                    }`}
                  />
                  <span
                    className={
                      status === "LIVE"
                        ? "font-semibold text-[#00D68F]"
                        : status === "ERROR"
                          ? "font-semibold text-red-400"
                          : "font-semibold text-yellow-400"
                    }
                  >
                    {status}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={toggleFullscreen}
                className="flex items-center gap-2 rounded-xl border border-[#00D68F]/30 bg-[#00D68F]/10 px-4 py-3 text-xs font-bold text-[#00D68F] transition hover:bg-[#00D68F]/20"
              >
                {isFullscreen ? "⛶ Exit full screen" : "⛶ Expand terminal"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[#263247] bg-[#080D18]/70 p-3">
              <p className="text-[10px] uppercase tracking-wider text-gray-500">
                Timeframe
              </p>
              <p className="mt-1 text-sm font-semibold text-white">
                {TIMEFRAMES.find((item) => item.seconds === timeframe)?.label}
              </p>
            </div>

            <div className="rounded-xl border border-[#263247] bg-[#080D18]/70 p-3">
              <p className="text-[10px] uppercase tracking-wider text-gray-500">
                Candles Loaded
              </p>
              <p className="mt-1 text-sm font-semibold text-white">
                {candleCount}
              </p>
            </div>

            <div className="col-span-2 rounded-xl border border-[#263247] bg-[#080D18]/70 p-3 sm:col-span-1">
              <p className="text-[10px] uppercase tracking-wider text-gray-500">
                Chart Status
              </p>
              <p className="mt-1 text-sm font-semibold text-[#00D68F]">
                {status === "LIVE" ? "Receiving data" : "Awaiting data"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Timeframe and Chart Controls */}
      <div className="border-b border-[#263247] px-3 py-3 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {TIMEFRAMES.map((item) => (
              <button
                key={item.seconds}
                onClick={() => setTimeframe(item.seconds)}
                className={`rounded-lg px-3 py-2 text-xs font-bold transition-all duration-200 ${
                  timeframe === item.seconds
                    ? "bg-[#00D68F] text-[#06111B] shadow-lg shadow-[#00D68F]/10"
                    : "bg-[#172033] text-gray-400 hover:bg-[#263247] hover:text-white"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setMobileToolsOpen((current) => !current)}
            className="rounded-lg border border-[#263247] bg-[#111B2B] px-3 py-2 text-xs font-semibold text-gray-300 transition hover:border-[#00D68F]/40 hover:text-white sm:hidden"
          >
            {mobileToolsOpen ? "Hide tools" : "Chart tools"}
          </button>

          <div className="hidden flex-wrap items-center gap-2 sm:flex">
            <button
              onClick={() => setShowMA((current) => !current)}
              className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                showMA
                  ? "border-yellow-400/30 bg-yellow-400/10 text-yellow-300"
                  : "border-[#263247] bg-[#111B2B] text-gray-400 hover:text-white"
              }`}
            >
              MA 20/50
            </button>

            <button
              onClick={() => setShowBB((current) => !current)}
              className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                showBB
                  ? "border-purple-400/30 bg-purple-400/10 text-purple-300"
                  : "border-[#263247] bg-[#111B2B] text-gray-400 hover:text-white"
              }`}
            >
              Bollinger
            </button>

            <button
              onClick={() => setDrawingMode((current) => !current)}
              className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                drawingMode
                  ? "border-[#FBBF24]/40 bg-[#FBBF24]/10 text-[#FBBF24]"
                  : "border-[#263247] bg-[#111B2B] text-gray-400 hover:text-white"
              }`}
            >
              {drawingMode ? "Click chart..." : "＋ Price level"}
            </button>
          </div>
        </div>

        {mobileToolsOpen && (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:hidden">
            <button
              onClick={() => setShowMA((current) => !current)}
              className={`rounded-lg border px-3 py-2.5 text-xs font-semibold transition ${
                showMA
                  ? "border-yellow-400/30 bg-yellow-400/10 text-yellow-300"
                  : "border-[#263247] bg-[#111B2B] text-gray-400"
              }`}
            >
              MA 20/50
            </button>

            <button
              onClick={() => setShowBB((current) => !current)}
              className={`rounded-lg border px-3 py-2.5 text-xs font-semibold transition ${
                showBB
                  ? "border-purple-400/30 bg-purple-400/10 text-purple-300"
                  : "border-[#263247] bg-[#111B2B] text-gray-400"
              }`}
            >
              Bollinger Bands
            </button>

            <button
              onClick={() => setDrawingMode((current) => !current)}
              className={`col-span-2 rounded-lg border px-3 py-2.5 text-xs font-semibold transition ${
                drawingMode
                  ? "border-[#FBBF24]/40 bg-[#FBBF24]/10 text-[#FBBF24]"
                  : "border-[#263247] bg-[#111B2B] text-gray-400"
              }`}
            >
              {drawingMode ? "Tap chart to place level" : "＋ Add price level"}
            </button>
          </div>
        )}
      </div>

      {/* Indicator Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[#263247] px-4 py-3">
        <div className="flex items-center gap-2 text-[10px] text-gray-400">
          <span className="h-0.5 w-4 bg-[#00D68F]" />
          Candles
        </div>

        {showMA && (
          <>
            <div className="flex items-center gap-2 text-[10px] text-gray-400">
              <span className="h-0.5 w-4 bg-yellow-400" />
              SMA 20
            </div>

            <div className="flex items-center gap-2 text-[10px] text-gray-400">
              <span className="h-0.5 w-4 bg-sky-400" />
              SMA 50
            </div>
          </>
        )}

        {showBB && (
          <div className="flex items-center gap-2 text-[10px] text-gray-400">
            <span className="h-0.5 w-4 bg-purple-400" />
            Bollinger Bands
          </div>
        )}
      </div>

      {/* Chart */}
      <div className="relative bg-[#0B1220] p-1 sm:p-2">
        {status !== "LIVE" && (
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-xl border border-[#263247] bg-[#111B2B]/95 px-5 py-3 text-center shadow-xl backdrop-blur">
            <div className="mx-auto mb-2 h-5 w-5 animate-spin rounded-full border-2 border-[#263247] border-t-[#00D68F]" />
            <p className="text-xs font-semibold text-white">
              {status === "ERROR"
                ? "Market connection error"
                : "Connecting to live market"}
            </p>
            <p className="mt-1 text-[10px] text-gray-500">
              {status === "ERROR"
                ? "Waiting to reconnect..."
                : "Loading price history..."}
            </p>
          </div>
        )}

        <div
          ref={chartContainer}
          className={`w-full transition-opacity duration-500 ${
            status === "LIVE" ? "opacity-100" : "opacity-70"
          }`}
        />
      </div>

      {/* Indicator Readings */}
      <div className="grid grid-cols-2 gap-3 border-t border-[#263247] bg-[#080D18] p-3 sm:grid-cols-3 sm:p-4">
        <div className="rounded-xl border border-[#263247] bg-[#111827] p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
            RSI · 14
          </p>
          <p
            className={`mt-2 text-lg font-bold ${
              rsi === null
                ? "text-gray-500"
                : rsi >= 70
                  ? "text-red-400"
                  : rsi <= 30
                    ? "text-[#00D68F]"
                    : "text-white"
            }`}
          >
            {rsi === null ? "--" : rsi.toFixed(2)}
          </p>
          <p className="mt-1 text-[10px] text-gray-500">
            {rsi === null
              ? "Waiting for data"
              : rsi >= 70
                ? "Upper RSI zone"
                : rsi <= 30
                  ? "Lower RSI zone"
                  : "Neutral zone"}
          </p>
        </div>

        <div className="rounded-xl border border-[#263247] bg-[#111827] p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
            MACD · 12/26
          </p>
          <p
            className={`mt-2 text-lg font-bold ${
              macd === null
                ? "text-gray-500"
                : macd >= 0
                  ? "text-[#00D68F]"
                  : "text-red-400"
            }`}
          >
            {macd === null ? "--" : formatPrice(macd)}
          </p>
          <p className="mt-1 text-[10px] text-gray-500">
            {macd === null
              ? "Waiting for data"
              : macd >= 0
                ? "Above zero"
                : "Below zero"}
          </p>
        </div>

        <div className="col-span-2 rounded-xl border border-[#263247] bg-[#111827] p-3 sm:col-span-1">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
            Chart Information
          </p>
          <p className="mt-2 text-sm font-bold text-white">
            {candleCount} candles
          </p>
          <p className="mt-1 text-[10px] text-gray-500">
            {selectedMarket.label} · {TIMEFRAMES.find((item) => item.seconds === timeframe)?.label}
          </p>
        </div>
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#263247] px-4 py-3">
        <p className="text-[10px] text-gray-500">
          F4FX MARKETS · Advanced Chart
        </p>
        <p className="text-[10px] font-semibold text-[#00D68F]">
          BEYOND THE TRADE
        </p>
      </div>
    </div>
  );
}
