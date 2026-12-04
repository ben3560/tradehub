
"use client";

import { useEffect, useRef, useState } from "react";
import { analyseMarket, type TradeSignal } from "./strategyEngine";
import { createMarketFeed, type MarketFeedStatus } from "./marketFeed";

type Bot = {
  id: number;
  name: string;
  market: string;
  strategy: string;
  direction: string;
  stake: number;
  duration: number;
  maxTrades: number;
  tradesExecuted: number;
  status: "Stopped" | "Running" | "Paused";
  createdAt: string;
};

const markets = [
  { label: "Volatility 75", value: "R_75" },
  { label: "Volatility 100", value: "R_100" },
  { label: "Boom 500", value: "BOOM500" },
  { label: "Crash 500", value: "CRASH500" },
];

const strategies = [
  "Moving Average Crossover",
  "RSI Reversal",
  "Trend Following",
  "Breakout Strategy",
  "Manual Signals",
];

export default function TradingBots() {
  const [bots, setBots] = useState<Bot[]>([]);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState("");
  const [market, setMarket] = useState("R_75");
  const [strategy, setStrategy] = useState(strategies[0]);
  const [direction, setDirection] = useState("CALL");
  const [stake, setStake] = useState("1");
  const [duration, setDuration] = useState("5");
  const [maxTrades, setMaxTrades] = useState("10");

  const [logs, setLogs] = useState<string[]>([
    "Bot Center initialized. Demo configuration only.",
  ]);
  const [botSignals, setBotSignals] = useState<
  Record<number, { signal: TradeSignal; reason: string; status: MarketFeedStatus }>
>({});

const lastProcessedSignals = useRef<Record<number, string>>({});
const executingBots = useRef<Record<number, boolean>>({});
const tradesInProgress = useRef<Record<number, boolean>>({});
  const addLog = (message: string) => {
    setLogs((previous) => [
      `${new Date().toLocaleTimeString()} — ${message}`,
      ...previous,
    ].slice(0, 30));
  };
    useEffect(() => {
  const executeBotTrade = async (
    bot: Bot,
    signal: TradeSignal
  ) => {
    if (executingBots.current[bot.id]) return;

    executingBots.current[bot.id] = true;

    try {
      addLog(
        `Bot "${bot.name}" detected ${signal}. Requesting demo trade quote...`
      );

      // Get the current trade price from Deriv.
      const quote = await new Promise<{ ask_price: number }>(
        (resolve, reject) => {
          const socket = new WebSocket(
            "wss://api.derivws.com/trading/v1/options/ws/public"
          );

          let settled = false;

          const finish = (
            error?: Error,
            askPrice?: number
          ) => {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);
            socket.close();

            if (error) {
              reject(error);
            } else if (askPrice !== undefined) {
              resolve({ ask_price: askPrice });
            } else {
              reject(new Error("Invalid trade quote."));
            }
          };

          const timeout = setTimeout(() => {
            finish(new Error("Trade quote timed out."));
          }, 12000);

          socket.onopen = () => {
            socket.send(
              JSON.stringify({
                proposal: 1,
                amount: bot.stake,
                basis: "stake",
                contract_type: signal,
                currency: "USD",
                duration: bot.duration,
                duration_unit: "m",
                underlying_symbol: bot.market,
                req_id: 701,
              })
            );
          };

          socket.onmessage = (event) => {
            try {
              const response = JSON.parse(event.data);

              if (response.error) {
                finish(
                  new Error(
                    response.error.message || "Quote request failed."
                  )
                );
                return;
              }

              if (response.proposal) {
                const askPrice = Number(
                  response.proposal.ask_price
                );

                if (!Number.isFinite(askPrice) || askPrice <= 0) {
                  finish(new Error("Deriv returned an invalid price."));
                  return;
                }

                finish(undefined, askPrice);
              }
            } catch {
              finish(new Error("Unable to read the trade quote."));
            }
          };

          socket.onerror = () => {
            finish(new Error("Could not connect to Deriv."));
          };
        }
      );

      // Submit the trade to our demo-only backend.
      const response = await fetch("/api/deriv/trade", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: bot.stake,
          maxPrice: quote.ask_price,
          duration: bot.duration,
          symbol: bot.market,
          contractType: signal,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Demo trade could not be confirmed."
        );
      }

      const trade = result.trade ?? {};

      const nextTradeCount = bot.tradesExecuted + 1;
      const reachedLimit = nextTradeCount >= bot.maxTrades;

      setBots((previous) =>
        previous.map((item) =>
          item.id === bot.id
            ? {
                ...item,
                tradesExecuted: nextTradeCount,
                status: reachedLimit ? "Stopped" : item.status,
              }
            : item
        )
      );

      addLog(
        `Bot "${bot.name}" successfully placed a DEMO ${signal} trade. Contract: ${trade.contract_id ?? "confirmed"}. Trades: ${nextTradeCount}/${bot.maxTrades}.`
      );

      if (reachedLimit) {
        addLog(
          `Bot "${bot.name}" stopped because it reached its maximum trade limit.`
        );
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown execution error.";

      addLog(
        `Bot "${bot.name}" paused for safety: ${message}`
      );

      // Do not automatically retry a trade whose outcome may be uncertain.
      setBots((previous) =>
        previous.map((item) =>
          item.id === bot.id
            ? { ...item, status: "Paused" }
            : item
        )
      );
    } finally {
      executingBots.current[bot.id] = false;
    }
  };

  const activeFeeds = bots
    .filter(
      (bot) =>
        bot.status === "Running" &&
        bot.tradesExecuted < bot.maxTrades
    )
    .map((bot) => {
      setBotSignals((previous) => ({
        ...previous,
        [bot.id]: {
          signal: "NONE",
          reason: "Connecting to market...",
          status: "Connecting",
        },
      }));

      return createMarketFeed(bot.market, 60, {
        onCandles: (candles) => {
          const result = analyseMarket(candles, bot.strategy);

          const latestCandle = candles[candles.length - 1];

          setBotSignals((previous) => ({
            ...previous,
            [bot.id]: {
              signal: result.signal,
              reason: result.reason,
              status: previous[bot.id]?.status ?? "Connected",
            },
          }));

          if (result.signal === "NONE" || !latestCandle?.epoch) {
            return;
          }

          const signalKey = `${latestCandle.epoch}:${result.signal}`;

          if (
            lastProcessedSignals.current[bot.id] === signalKey ||
            executingBots.current[bot.id]
          ) {
            return;
          }

          // Record the signal before starting execution to prevent duplicates.
          lastProcessedSignals.current[bot.id] = signalKey;

          void executeBotTrade(bot, result.signal);
        },

        onStatus: (status) => {
          setBotSignals((previous) => ({
            ...previous,
            [bot.id]: {
              signal: previous[bot.id]?.signal ?? "NONE",
              reason:
                previous[bot.id]?.reason ??
                "Waiting for market data.",
              status,
            },
          }));
        },

        onError: (message) => {
          setBotSignals((previous) => ({
            ...previous,
            [bot.id]: {
              signal: "NONE",
              reason: message,
              status: "Error",
            },
          }));
        },
      });
    });

  return () => {
    activeFeeds.forEach((feed) => feed.disconnect());
  };
}, [bots]);

  const createBot = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!name.trim() || Number(stake) <= 0) return;

    const newBot: Bot = {
      id: Date.now(),
      name: name.trim(),
      market,
      strategy,
      direction,
      stake: Number(stake),
      duration: Number(duration),
      maxTrades: Number(maxTrades),
     tradesExecuted: 0,
      status: "Stopped",
      createdAt: new Date().toLocaleString(),
    };

    setBots((previous) => [...previous, newBot]);
    addLog(`Bot "${newBot.name}" created successfully.`);

    setName("");
    setShowForm(false);
  };

  const updateBot = (
    id: number,
    status: Bot["status"]
  ) => {
    setBots((previous) =>
      previous.map((bot) =>
        bot.id === id ? { ...bot, status } : bot
      )
    );

    const bot = bots.find((item) => item.id === id);

    if (bot) {
      addLog(`Bot "${bot.name}" changed to ${status}.`);
    }
  };

  const deleteBot = (id: number) => {
    const bot = bots.find((item) => item.id === id);

    setBots((previous) =>
      previous.filter((item) => item.id !== id)
    );

    if (bot) addLog(`Bot "${bot.name}" deleted.`);
  };

  const runningBots = bots.filter(
    (bot) => bot.status === "Running"
  ).length;

  const pausedBots = bots.filter(
    (bot) => bot.status === "Paused"
  ).length;

  const stoppedBots = bots.filter(
    (bot) => bot.status === "Stopped"
  ).length;

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">
            Bot Management
          </h2>
          <p className="mt-1 text-sm text-gray-400">
            Create, configure and manage your trading bots.
          </p>
        </div>

        <button
          onClick={() => setShowForm(!showForm)}
          className="rounded-lg bg-green-500 px-5 py-3 text-sm font-bold text-black transition hover:bg-green-400"
        >
          {showForm ? "Close Form" : "+ Create New Bot"}
        </button>
      </div>

      {/* Demo notice */}
      <div className="rounded-xl border border-green-500/30 bg-green-500/10 p-4">
        <p className="text-sm font-semibold text-green-400">
          Demo Bot Workspace
        </p>
        <p className="mt-1 text-sm text-gray-300">
          Bot controls currently manage simulated bot states.
          No trades are being executed.
        </p>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total Bots", value: bots.length },
          { label: "Running Bots", value: runningBots },
          { label: "Paused Bots", value: pausedBots },
          { label: "Stopped Bots", value: stoppedBots },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-gray-800 bg-[#111827] p-5"
          >
            <p className="text-sm text-gray-400">{item.label}</p>
            <h3 className="mt-3 text-3xl font-bold text-white">
              {item.value}
            </h3>
          </div>
        ))}
      </div>

      {/* Create Bot Form */}
      {showForm && (
        <form
          onSubmit={createBot}
          className="space-y-5 rounded-xl border border-gray-800 bg-[#111827] p-6"
        >
          <div>
            <h3 className="text-lg font-bold text-white">
              Configure New Bot
            </h3>
            <p className="mt-1 text-sm text-gray-400">
              Set up your bot's trading preferences.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Bot Name
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Volatility Hunter"
                className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white outline-none focus:border-green-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Market
              </label>
              <select
                value={market}
                onChange={(e) => setMarket(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white outline-none focus:border-green-500"
              >
                {markets.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Trading Strategy
              </label>
              <select
                value={strategy}
                onChange={(e) => setStrategy(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white outline-none focus:border-green-500"
              >
                {strategies.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Trade Direction
              </label>
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white outline-none focus:border-green-500"
              >
                <option value="CALL">CALL</option>
                <option value="PUT">PUT</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Stake (USD)
              </label>
              <input
                type="number"
                min="0.35"
                max="10000"
                step="0.01"
                required
                value={stake}
                onChange={(e) => setStake(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white outline-none focus:border-green-500"
              />
                        </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Maximum Trades
              </label>
              <input
                type="number"
                min="1"
                max="1000"
                required
                value={maxTrades}
                onChange={(e) => setMaxTrades(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white outline-none focus:border-green-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Contract Duration
              </label>
              <select
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-[#080d18] p-3 text-white outline-none focus:border-green-500"
              >
                {[1, 2, 5, 10, 15].map((value) => (
                  <option key={value} value={value}>
                    {value} minute{value > 1 ? "s" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              className="rounded-lg bg-green-500 px-6 py-3 font-bold text-black hover:bg-green-400"
            >
              Create Bot
            </button>

            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-gray-700 px-6 py-3 text-gray-300 hover:bg-gray-800"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Bot List */}
      <div className="overflow-hidden rounded-xl border border-gray-800 bg-[#111827]">
        <div className="border-b border-gray-800 p-5">
          <h3 className="text-lg font-bold text-white">
            Your Trading Bots
          </h3>
          <p className="mt-1 text-sm text-gray-400">
            Manage your configured trading strategies.
          </p>
        </div>

        {bots.length === 0 ? (
          <div className="p-12 text-center">
            <div className="text-4xl">🤖</div>
            <h3 className="mt-4 text-lg font-semibold text-white">
              No bots created yet
            </h3>
            <p className="mt-2 text-sm text-gray-400">
              Create your first bot to get started.
            </p>
            <button
              onClick={() => setShowForm(true)}
              className="mt-5 rounded-lg bg-green-500 px-5 py-3 font-bold text-black"
            >
              Create Your First Bot
            </button>
          </div>
        ) : (
          <div className="divide-y divide-gray-800">
            {bots.map((bot) => (
              <div
                key={bot.id}
                className="flex flex-col gap-5 p-5 xl:flex-row xl:items-center xl:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <h4 className="font-bold text-white">
                      {bot.name}
                    </h4>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        bot.status === "Running"
                          ? "bg-green-500/15 text-green-400"
                          : bot.status === "Paused"
                          ? "bg-yellow-500/15 text-yellow-400"
                          : "bg-gray-700 text-gray-300"
                      }`}
                    >
                      {bot.status}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3 text-sm text-gray-400 md:grid-cols-3">
                    <p>Market: <span className="text-white">{bot.market}</span></p>
                    <p>Strategy: <span className="text-white">{bot.strategy}</span></p>
                    <p>Direction: <span className="text-white">{bot.direction}</span></p>
                    <p>Stake: <span className="text-white">${bot.stake.toFixed(2)}</span></p>
                    <p>Duration: <span className="text-white">{bot.duration} min</span></p>
                                    </div>

                  {/* Live Strategy Signals */}
                  <div className="mt-4 rounded-lg border border-gray-700 bg-[#080d18] p-4">
                    <p className="text-sm font-semibold text-white">
                      Live Strategy Analysis
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <span className="text-xs text-gray-400">
                        Connection:
                      </span>

                      <span className="text-xs text-green-400">
                        {botSignals[bot.id]?.status ?? "Disconnected"}
                      </span>

                      <span className="text-xs text-gray-400">
                        Signal:
                      </span>

                      <span className={`text-xs font-bold ${
                        botSignals[bot.id]?.signal === "CALL"
                          ? "text-green-400"
                          : botSignals[bot.id]?.signal === "PUT"
                          ? "text-red-400"
                          : "text-yellow-400"
                      }`}>
                        {botSignals[bot.id]?.signal ?? "WAIT"}
                      </span>
                    </div>

                    <p className="mt-2 text-xs text-gray-400">
                      {botSignals[bot.id]?.reason ??
                        "Start this bot to begin market analysis."}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {bot.status !== "Running" && (
                    <button
                      onClick={() => updateBot(bot.id, "Running")}
                      className="rounded-lg bg-green-500 px-4 py-2 text-sm font-bold text-black hover:bg-green-400"
                    >
                      Start
                    </button>
                  )}

                  {bot.status === "Running" && (
                    <button
                      onClick={() => updateBot(bot.id, "Paused")}
                      className="rounded-lg bg-yellow-500 px-4 py-2 text-sm font-bold text-black hover:bg-yellow-400"
                    >
                      Pause
                    </button>
                  )}

                  {bot.status !== "Stopped" && (
                    <button
                      onClick={() => updateBot(bot.id, "Stopped")}
                      className="rounded-lg border border-gray-600 px-4 py-2 text-sm text-gray-300 hover:bg-gray-800"
                    >
                      Stop
                    </button>
                  )}

                  <button
                    onClick={() => deleteBot(bot.id)}
                    className="rounded-lg border border-red-500/40 px-4 py-2 text-sm text-red-400 hover:bg-red-500/10"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Activity Logs */}
      <div className="rounded-xl border border-gray-800 bg-[#111827]">
        <div className="border-b border-gray-800 p-5">
          <h3 className="font-bold text-white">Bot Activity</h3>
          <p className="mt-1 text-sm text-gray-400">
            Recent bot management events.
          </p>
        </div>

        <div className="max-h-64 space-y-3 overflow-y-auto p-5">
          {logs.map((log, index) => (
            <div
              key={`${index}-${log}`}
              className="border-b border-gray-800 pb-3 text-sm text-gray-400 last:border-0"
            >
              {log}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
