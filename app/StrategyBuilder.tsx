"use client";

import { useEffect, useRef, useState } from "react";
import {
  analyseCustomStrategy,
  calculateIndicatorSnapshot,
  type IndicatorSnapshot,
  type MarketCandle,
  type StrategyResult,
} from "./strategyEngine";

type Strategy = {
  id: number;
  name: string;
  market: string;
  indicator: string;
  condition: string;
  stake: number;
  duration: number;
};
type SignalHistoryItem = {
  id: string;
  timestamp: number;
  market: string;
  strategy: string;
  signal: "CALL" | "PUT" | "WAIT";
  price: number;
  reason: string;
  indicators: IndicatorSnapshot;
};

function toCandle(value: Record<string, unknown>): MarketCandle | null {
  const open = Number(value.open);
  const high = Number(value.high);
  const low = Number(value.low);
  const close = Number(value.close);
  const epoch = Number(value.epoch ?? value.open_time);

  if (
    ![open, high, low, close].every(Number.isFinite) ||
    close <= 0
  ) {
    return null;
  }

  return {
    open,
    high,
    low,
    close,
    ...(Number.isFinite(epoch) ? { epoch } : {}),
  };
}

export default function StrategyBuilder() {
  const [strategyName, setStrategyName] = useState("My Trading Strategy");
  const [market, setMarket] = useState("R_75");
  const [indicator, setIndicator] = useState("Moving Average");
  const [condition, setCondition] = useState("Crossover");
  const [stake, setStake] = useState("1");
  const [duration, setDuration] = useState("1");

  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [indicators, setIndicators] = useState<IndicatorSnapshot | null>(null);
  const [signalHistory, setSignalHistory] = useState<SignalHistoryItem[]>([]);
  const [message, setMessage] = useState("");

  const [selectedStrategyId, setSelectedStrategyId] = useState<number | null>(null);
  const [analysisEnabled, setAnalysisEnabled] = useState(false);
  const [analysisStatus, setAnalysisStatus] = useState("Not connected");
  const [analysisResult, setAnalysisResult] = useState<StrategyResult | null>(null);
  const [latestPrice, setLatestPrice] = useState<number | null>(null);
  const [completedCandles, setCompletedCandles] = useState(0);
  const [lastCandleTime, setLastCandleTime] = useState("");

  const candlesRef = useRef<MarketCandle[]>([]);
  const currentCandleRef = useRef<MarketCandle | null>(null);

  const selectedStrategy = strategies.find(
    (item) => item.id === selectedStrategyId
  );

  const saveStrategy = () => {
    const name = strategyName.trim();
    const stakeValue = Number(stake);
    const durationValue = Number(duration);

    if (!name) {
      setMessage("Please enter a strategy name.");
      return;
    }

    if (!Number.isFinite(stakeValue) || stakeValue < 0.35 || stakeValue > 10000) {
      setMessage("Stake must be between $0.35 and $10,000.");
      return;
    }

    if (!Number.isInteger(durationValue) || durationValue < 1 || durationValue > 15) {
      setMessage("Duration must be between 1 and 15 whole minutes.");
      return;
    }

    const strategy: Strategy = {
      id: editingId ?? Date.now(),
      name,
      market,
      indicator,
      condition,
      stake: stakeValue,
      duration: durationValue,
    };

    if (editingId !== null) {
      setStrategies((previous) =>
        previous.map((item) => item.id === editingId ? strategy : item)
      );
      setMessage("Strategy updated successfully.");
    } else {
      setStrategies((previous) => [...previous, strategy]);
      setMessage("Strategy saved successfully.");
    }

    setSelectedStrategyId(strategy.id);
    setEditingId(null);
    setStrategyName("My Trading Strategy");
    setMarket("R_75");
    setIndicator("Moving Average");
    setCondition("Crossover");
    setStake("1");
    setDuration("1");
  };

  const editStrategy = (strategy: Strategy) => {
    setStrategyName(strategy.name);
    setMarket(strategy.market);
    setIndicator(strategy.indicator);
    setCondition(strategy.condition);
    setStake(String(strategy.stake));
    setDuration(String(strategy.duration));
    setEditingId(strategy.id);
    setMessage("Editing selected strategy.");
  };

  const deleteStrategy = (id: number) => {
    setStrategies((previous) => previous.filter((item) => item.id !== id));

    if (editingId === id) {
      setEditingId(null);
    }

    if (selectedStrategyId === id) {
      setSelectedStrategyId(null);
      setAnalysisEnabled(false);
      setAnalysisResult(null);
    }

    setMessage("Strategy deleted.");
  };

  useEffect(() => {
    if (!analysisEnabled || !selectedStrategy) {
      return;
    }

    let manuallyClosed = false;

    candlesRef.current = [];
    currentCandleRef.current = null;

    setAnalysisStatus("Connecting to Deriv...");
    setAnalysisResult(null);
    setIndicators(null);
    setLatestPrice(null);
    setCompletedCandles(0);
    setLastCandleTime("");

    const socket = new WebSocket(
      "wss://api.derivws.com/trading/v1/options/ws/public"
    );

    socket.onopen = () => {
      setAnalysisStatus("Connected — loading market candles");

      socket.send(
        JSON.stringify({
          ticks_history: selectedStrategy.market,
          adjust_start_time: 1,
          count: 100,
          end: "latest",
          granularity: 60,
          style: "candles",
          subscribe: 1,
          req_id: 1001,
        })
      );
    };

    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);

        if (payload.error) {
          setAnalysisStatus(
            payload.error.message || "Market feed error."
          );
          return;
        }

        // Initial historical candle data
        if (Array.isArray(payload.candles)) {
          const history = payload.candles
            .map((item: Record<string, unknown>) => toCandle(item))
            .filter((item: MarketCandle | null): item is MarketCandle => item !== null);

          if (history.length > 0) {
            // Keep the latest candle separate because it may still be forming.
            candlesRef.current = history.slice(0, -1);
            currentCandleRef.current = history[history.length - 1];

            setLatestPrice(history[history.length - 1].close);
            setCompletedCandles(candlesRef.current.length);
            setAnalysisStatus("Live — waiting for completed candle");
          }
        }

        // Live updates to the current candle
        if (payload.ohlc) {
          const incoming = toCandle(payload.ohlc);

          if (!incoming) return;

          const current = currentCandleRef.current;

          if (!current) {
            currentCandleRef.current = incoming;
            setLatestPrice(incoming.close);
            return;
          }

          // Update the candle while it is still forming.
          if (
            incoming.epoch === undefined ||
            current.epoch === undefined ||
            incoming.epoch === current.epoch
          ) {
            currentCandleRef.current = incoming;
            setLatestPrice(incoming.close);
            return;
          }

          // A new candle means the previous candle has closed.
          if (incoming.epoch > current.epoch) {
            const completed = [
              ...candlesRef.current,
              current,
            ].slice(-200);

            candlesRef.current = completed;
            currentCandleRef.current = incoming;

            setLatestPrice(incoming.close);
            setCompletedCandles(completed.length);
            setLastCandleTime(
              current.epoch
                ? new Date(current.epoch * 1000).toLocaleTimeString()
                : ""
            );

            const snapshot = calculateIndicatorSnapshot(completed);
            setIndicators(snapshot);

            const result = analyseCustomStrategy(completed, {
              name: selectedStrategy.name,
              indicator: selectedStrategy.indicator,
              condition: selectedStrategy.condition,
            });

            const completedCandle = completed[completed.length - 1];
            const signalTimestamp = completedCandle?.epoch
              ? completedCandle.epoch * 1000
              : Date.now();

            const historyItem: SignalHistoryItem = {
              id: `${selectedStrategy.id}-${completedCandle?.epoch ?? Date.now()}`,
              timestamp: signalTimestamp,
              market: selectedStrategy.market,
              strategy: selectedStrategy.name,
              signal: result.signal === "NONE" ? "WAIT" : result.signal,
              price: completedCandle?.close ?? 0,
              reason: result.reason,
              indicators: snapshot,
            };

            setSignalHistory((previous) =>
              [historyItem, ...previous].slice(0, 50)
            );

            setAnalysisResult(result);
            setAnalysisStatus("Live — analysing completed candles");
          }
        }
      } catch {
        setAnalysisStatus("Unable to process market data.");
      }
    };

    socket.onerror = () => {
      setAnalysisStatus("Market connection error.");
    };

    socket.onclose = () => {
      if (!manuallyClosed) {
        setAnalysisStatus("Disconnected — restart live analysis.");
      }
    };

    return () => {
      manuallyClosed = true;
      socket.close();
    };
  }, [
    analysisEnabled,
    selectedStrategy?.id,
    selectedStrategy?.market,
    selectedStrategy?.name,
    selectedStrategy?.indicator,
    selectedStrategy?.condition,
  ]);

  const stopAnalysis = () => {
    setAnalysisEnabled(false);
    setAnalysisStatus("Analysis stopped");
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">
          Strategy Builder
        </h2>
        <p className="mt-2 text-sm text-gray-400">
          Design, configure and analyse your own trading strategies.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-5 rounded-xl border border-gray-800 bg-[#111827] p-6">
          <h3 className="text-lg font-semibold text-white">
            Strategy Configuration
          </h3>

          <div>
            <label className="mb-2 block text-sm text-gray-400">
              Strategy Name
            </label>
            <input
              value={strategyName}
              onChange={(e) => setStrategyName(e.target.value)}
              className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm text-gray-400">
              Trading Market
            </label>
            <select
              value={market}
              onChange={(e) => setMarket(e.target.value)}
              className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white"
            >
              <option value="R_75">Volatility 75</option>
              <option value="R_100">Volatility 100</option>
              <option value="BOOM500">Boom 500</option>
              <option value="CRASH500">Crash 500</option>
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm text-gray-400">
              Technical Indicator
            </label>
            <select
              value={indicator}
              onChange={(e) => setIndicator(e.target.value)}
              className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white"
            >
              <option>Moving Average</option>
              <option>RSI</option>
              <option>MACD</option>
              <option>Bollinger Bands</option>
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm text-gray-400">
              Entry Condition
            </label>
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
              className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white"
            >
              <option>Crossover</option>
              <option>Cross Above</option>
              <option>Cross Below</option>
              <option>Overbought</option>
              <option>Oversold</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-2 block text-sm text-gray-400">
                Stake (USD)
              </label>
              <input
                type="number"
                min="0.35"
                max="10000"
                step="0.01"
                value={stake}
                onChange={(e) => setStake(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-400">
                Duration (Minutes)
              </label>
              <input
                type="number"
                min="1"
                max="15"
                step="1"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={saveStrategy}
            className="w-full rounded-lg bg-emerald-500 p-3 font-semibold text-[#080d18] transition hover:bg-emerald-400"
          >
            {editingId !== null ? "Update Strategy" : "Save Strategy"}
          </button>

          {editingId !== null && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setStrategyName("My Trading Strategy");
                setMarket("R_75");
                setIndicator("Moving Average");
                setCondition("Crossover");
                setStake("1");
                setDuration("1");
                setMessage("Editing cancelled.");
              }}
              className="w-full rounded-lg border border-gray-700 p-3 text-gray-300 hover:bg-gray-800"
            >
              Cancel Editing
            </button>
          )}

          {message && (
            <p className="text-sm text-emerald-400" role="status">
              {message}
            </p>
          )}
        </div>

        <div className="space-y-5 rounded-xl border border-gray-800 bg-[#111827] p-6">
          <h3 className="text-lg font-semibold text-white">
            Strategy Overview
          </h3>

          <div className="space-y-4 text-sm">
            <div className="flex justify-between border-b border-gray-800 pb-3">
              <span className="text-gray-400">Strategy</span>
              <span className="text-white">{strategyName || "Untitled"}</span>
            </div>
            <div className="flex justify-between border-b border-gray-800 pb-3">
              <span className="text-gray-400">Market</span>
              <span className="text-white">{market}</span>
            </div>
            <div className="flex justify-between border-b border-gray-800 pb-3">
              <span className="text-gray-400">Indicator</span>
              <span className="text-white">{indicator}</span>
            </div>
            <div className="flex justify-between border-b border-gray-800 pb-3">
              <span className="text-gray-400">Entry Condition</span>
              <span className="text-white">{condition}</span>
            </div>
            <div className="flex justify-between border-b border-gray-800 pb-3">
              <span className="text-gray-400">Stake</span>
              <span className="text-white">${stake || "0"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Duration</span>
              <span className="text-white">{duration} minute(s)</span>
            </div>
          </div>

          <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-4">
            <p className="text-sm font-medium text-amber-400">
              Analysis-only mode
            </p>
            <p className="mt-1 text-xs leading-5 text-gray-400">
              Live market data is used to analyse completed candles.
              This feature does not place trades.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-5 rounded-xl border border-gray-800 bg-[#111827] p-6">
        <div>
          <h3 className="text-lg font-semibold text-white">
            Live Strategy Analysis
          </h3>
          <p className="mt-1 text-sm text-gray-400">
            Select a saved strategy to analyse its market in real time.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <select
            value={selectedStrategyId ?? ""}
            onChange={(e) => {
              setAnalysisEnabled(false);
              setAnalysisResult(null);
              setIndicators(null);
              setSelectedStrategyId(
                e.target.value ? Number(e.target.value) : null
              );
            }}
            className="flex-1 rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white"
          >
            <option value="">Select a saved strategy</option>
            {strategies.map((strategy) => (
              <option key={strategy.id} value={strategy.id}>
                {strategy.name} — {strategy.market}
              </option>
            ))}
          </select>

          {!analysisEnabled ? (
            <button
              type="button"
              disabled={!selectedStrategy}
              onClick={() => setAnalysisEnabled(true)}
              className="rounded-lg bg-emerald-500 px-6 py-3 font-semibold text-[#080d18] hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Start Analysis
            </button>
          ) : (
            <button
              type="button"
              onClick={stopAnalysis}
              className="rounded-lg border border-red-500/40 px-6 py-3 font-semibold text-red-400 hover:bg-red-500/10"
            >
              Stop Analysis
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg bg-[#080d18] p-4">
            <p className="text-xs text-gray-400">Connection</p>
            <p className="mt-2 font-semibold text-white">{analysisStatus}</p>
          </div>

          <div className="rounded-lg bg-[#080d18] p-4">
            <p className="text-xs text-gray-400">Latest Price</p>
            <p className="mt-2 font-semibold text-white">
              {latestPrice !== null ? latestPrice.toFixed(4) : "--"}
            </p>
          </div>

          <div className="rounded-lg bg-[#080d18] p-4">
            <p className="text-xs text-gray-400">Completed Candles</p>
            <p className="mt-2 font-semibold text-white">{completedCandles}</p>
          </div>

          <div className="rounded-lg bg-[#080d18] p-4">
            <p className="text-xs text-gray-400">Last Analysed Candle</p>
            <p className="mt-2 font-semibold text-white">
              {lastCandleTime || "--"}
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-gray-800 bg-[#080d18] p-5">
          <div className="mb-4 flex items-center justify-between">
    <div>
      <h3 className="text-lg font-semibold text-white">
        Live Technical Indicators
      </h3>
      <p className="text-xs text-gray-500">
        Calculated from completed market candles
      </p>
    </div>
    <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400">
      LIVE
    </span>
  </div>

  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
    <div className="rounded-lg border border-gray-800 p-3">
      <p className="text-xs text-gray-500">Moving Average 9</p>
      <p className="mt-1 font-semibold text-white">
        {indicators?.movingAverage9?.toFixed(4) ?? "--"}
      </p>
    </div>

    <div className="rounded-lg border border-gray-800 p-3">
      <p className="text-xs text-gray-500">Moving Average 21</p>
      <p className="mt-1 font-semibold text-white">
        {indicators?.movingAverage21?.toFixed(4) ?? "--"}
      </p>
    </div>

    <div className="rounded-lg border border-gray-800 p-3">
      <p className="text-xs text-gray-500">RSI (14)</p>
      <p className="mt-1 font-semibold text-white">
        {indicators?.rsi?.toFixed(2) ?? "--"}
      </p>
      <p className="mt-1 text-xs text-gray-500">Reference: 30 / 70</p>
    </div>

    <div className="rounded-lg border border-gray-800 p-3">
      <p className="text-xs text-gray-500">MACD Line</p>
      <p className="mt-1 font-semibold text-white">
        {indicators?.macdLine?.toFixed(4) ?? "--"}
      </p>
    </div>

    <div className="rounded-lg border border-gray-800 p-3">
      <p className="text-xs text-gray-500">MACD Signal</p>
      <p className="mt-1 font-semibold text-white">
        {indicators?.macdSignal?.toFixed(4) ?? "--"}
      </p>
    </div>

    <div className="rounded-lg border border-gray-800 p-3">
      <p className="text-xs text-gray-500">Bollinger Upper</p>
      <p className="mt-1 font-semibold text-white">
        {indicators?.bollingerUpper?.toFixed(4) ?? "--"}
      </p>
    </div>

    <div className="rounded-lg border border-gray-800 p-3">
      <p className="text-xs text-gray-500">Bollinger Middle</p>
      <p className="mt-1 font-semibold text-white">
        {indicators?.bollingerMiddle?.toFixed(4) ?? "--"}
      </p>
    </div>

    <div className="rounded-lg border border-gray-800 p-3">
      <p className="text-xs text-gray-500">Bollinger Lower</p>
      <p className="mt-1 font-semibold text-white">
        {indicators?.bollingerLower?.toFixed(4) ?? "--"}
      </p>
    </div>
          </div>
        </div>

        <div className="rounded-lg border border-gray-800 bg-[#080d18] p-5">
          <p className="text-sm text-gray-400">Latest Strategy Signal</p>

          <p
            className={`mt-3 text-3xl font-bold ${
              analysisResult?.signal === "CALL"
                ? "text-emerald-400"
                : analysisResult?.signal === "PUT"
                  ? "text-red-400"
                  : "text-amber-400"
            }`}
          >
            {analysisResult
              ? analysisResult.signal === "NONE"
                ? "WAIT"
                : analysisResult.signal
              : "--"}
          </p>

          <p className="mt-3 text-sm text-gray-300">
            {analysisResult?.reason ||
              "Start analysis to receive your strategy signal."}
          </p>

          {analysisResult && (
            <p className="mt-2 text-xs text-gray-500">
              Strategy: {analysisResult.strategy}
            </p>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-gray-800 bg-[#111827] p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-white">Signal History</h3>
            <p className="mt-1 text-sm text-gray-400">
              Recent signals from completed one-minute candles
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-sm text-emerald-400">
              {signalHistory.length} / 50
            </span>
            <button
              type="button"
              onClick={() => setSignalHistory([])}
              disabled={signalHistory.length === 0}
              className="rounded-lg border border-gray-700 px-3 py-2 text-xs text-gray-300 hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Clear History
            </button>
          </div>
        </div>

        {signalHistory.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-700 p-8 text-center">
            <p className="text-gray-400">No signals recorded yet.</p>
            <p className="mt-1 text-sm text-gray-500">
              Start analysis and history will appear after each completed candle.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-xs uppercase text-gray-500">
                  <th className="px-3 py-3 font-medium">Time</th>
                  <th className="px-3 py-3 font-medium">Market</th>
                  <th className="px-3 py-3 font-medium">Strategy</th>
                  <th className="px-3 py-3 font-medium">Signal</th>
                  <th className="px-3 py-3 font-medium">Price</th>
                  <th className="px-3 py-3 font-medium">RSI</th>
                  <th className="px-3 py-3 font-medium">MA 9</th>
                  <th className="px-3 py-3 font-medium">MA 21</th>
                  <th className="px-3 py-3 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody>
                {signalHistory.map((item) => (
                  <tr key={item.id} className="border-b border-gray-800/70 last:border-0">
                    <td className="whitespace-nowrap px-3 py-3 text-gray-400">
                      {new Date(item.timestamp).toLocaleString()}
                    </td>
                    <td className="px-3 py-3 text-white">{item.market}</td>
                    <td className="px-3 py-3 text-gray-300">{item.strategy}</td>
                    <td className="px-3 py-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          item.signal === "CALL"
                            ? "bg-emerald-500/10 text-emerald-400"
                            : item.signal === "PUT"
                              ? "bg-red-500/10 text-red-400"
                              : "bg-amber-500/10 text-amber-400"
                        }`}
                      >
                        {item.signal}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-white">
                      {item.price.toFixed(4)}
                    </td>
                    <td className="px-3 py-3 text-gray-300">
                      {item.indicators.rsi?.toFixed(2) ?? "--"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-gray-300">
                      {item.indicators.movingAverage9?.toFixed(4) ?? "--"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-gray-300">
                      {item.indicators.movingAverage21?.toFixed(4) ?? "--"}
                    </td>
                    <td className="min-w-[240px] px-3 py-3 text-gray-400">
                      {item.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-gray-800 bg-[#111827] p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-white">
              Saved Strategies
            </h3>
            <p className="mt-1 text-sm text-gray-400">
              Your configured trading strategies
            </p>
          </div>
          <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-sm text-emerald-400">
            {strategies.length} saved
          </span>
        </div>

        {strategies.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-700 p-8 text-center">
            <p className="text-gray-400">No strategies saved yet.</p>
            <p className="mt-1 text-sm text-gray-500">
              Configure your first strategy above.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {strategies.map((strategy) => (
              <div
                key={strategy.id}
                className="flex flex-col gap-4 rounded-lg border border-gray-800 bg-[#080d18] p-4 md:flex-row md:items-center md:justify-between"
              >
                <div>
                  <h4 className="font-semibold text-white">
                    {strategy.name}
                  </h4>
                  <p className="mt-1 text-sm text-gray-400">
                    {strategy.market} · {strategy.indicator} · {strategy.condition}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    ${strategy.stake} stake · {strategy.duration} minute(s)
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => editStrategy(strategy)}
                    className="rounded-lg border border-gray-700 px-4 py-2 text-sm text-white hover:bg-gray-800"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteStrategy(strategy.id)}
                    className="rounded-lg border border-red-500/30 px-4 py-2 text-sm text-red-400 hover:bg-red-500/10"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
